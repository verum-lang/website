---
sidebar_position: 8
title: Tests
description: "Documentation Verum : Tests."
locale: "fr"
canonicalId: "tooling/testing"
canonicalSha256: "431e980aecb0ddd7"
slug: "/fr/docs/tooling/testing"
---

# Les tests dans Verum {#testing-in-verum}

La surface de test de Verum est intégrée directement dans le binaire `verum`.
Il n’y a aucun exécuteur de tests séparé à installer, aucun fichier de
configuration à amorcer, et rien d’équivalent à `cargo test` vs `nextest` vs
`proptest` vs `insta` vs `criterion` vs `tap-junit` — tous les styles de test
dont une base de code de production a besoin sont accessibles depuis une seule
commande.

:::tip{title="Tous les exemples de cette page passent `verum check`"}
Chaque extrait de code utilise des attributs réels, des fonctions réelles de la
bibliothèque standard et des options CLI réelles de la version actuelle de
`verum`. Les exemples qui illustrent des fonctionnalités de niveau Stage-2
(`@before_each`, `@after_each`, `@snapshot`, simulations du système de
contextes via `provide [...]`) sont explicitement signalés — les copier-coller
aujourd’hui ne compilera *pas*.
:::

Cette page constitue le point d’entrée de cette surface. Chaque section renvoie
le cas échéant vers un document plus détaillé.

```bash
verum test                    # exécute tous les @test, @property, @test_case
verum test --interp           # idem, mais via l’interpréteur de Niveau 0
verum test --list             # n’exécute rien, affiche seulement ce qui a été découvert
verum test --format junit     # émet du JUnit XML pour la CI
verum bench                   # exécute tous les @bench avec échantillonnage à budget temporel
```

## Découverte {#discovery}

`verum test` parcourt `tests/*.vr` (récursivement) et collecte :

| Attribut | Ce qu’il devient |
|----------|------------------|
| `@test fn f() { … }` | une entrée de test nommée `modulename::f` |
| `@property fn f(args…) { … }` | une entrée **fondée sur les propriétés** — le harnais fournit des entrées aléatoires et réduit en cas d’échec |
| `@test_case(args…)` sur une fonction | N entrées, `modulename::f[0]`, `modulename::f[1]`, … |
| `@ignore` / `@ignored` | l’entrée est présente mais ignorée par défaut |
| test sur fichier entier (le fichier contient `fn main()` et aucun `@test`, `@test_case` ni `@property`) | une entrée nommée d’après le fichier |

Si un gabarit sous `tests/` contient un paquet muni de son propre `Verum.toml`
ou `verum.toml`, la découverte ignore le répertoire de build `target/` de ce
paquet. Vous pouvez toujours utiliser `tests/target/` pour des sources de test
ordinaires lorsque `tests/` ne contient pas de manifeste de paquet.

L’exécuteur analyse chaque fichier et évalue `@cfg` avant de lister ou
d’exécuter les tests. Le mode test active `@cfg(test)`. La liste
`[features].default` du manifeste fournit les fonctionnalités activées. Un test
désactivé ne laisse aucune entrée, même lorsque le même fichier définit un
assistant `main`. Si tous les tests sont désactivés, la suite JSON et le résumé
rapportent zéro test.

L’interpréteur compile chaque fichier de test séparément. Deux fichiers sous
`tests/` ou `core-tests/` peuvent chacun définir `main` et des assistants privés
portant les mêmes noms. L’exécution d’un script à la racine du paquet ne charge
pas ces répertoires de test comme modules d’application. Un répertoire tel que
`src/tests/` appartient toujours à l’application.

Utilisez `src/lib.vr` pour les déclarations partagées avec les tests. Dans un
paquet n’ayant que `src/main.vr` comme point d’entrée source, un fichier de test
qui définit son propre `main` s’exécute indépendamment du point d’entrée de
l’application. Un fichier de test sans `main` peut utiliser des déclarations
issues du point d’entrée de l’application.

Les erreurs de syntaxe et les conditions `@cfg` mal formées arrêtent la
découverte. Le message pointe vers la ligne et la colonne du fichier analysé par
l’exécuteur. Un corps manquant ou ambigu provoque une erreur de compilation
lorsque le test s’exécute. L’interpréteur vérifie la déclaration sélectionnée
dans son fichier source, y compris lorsqu’un autre module définit une fonction
portant le même nom.

Pour inspecter la liste des tests actifs, exécutez l’une ou l’autre commande.

```bash
verum test --list
verum test --list --format json     # lisible par machine
```

## Niveaux d’exécution {#execution-tiers}

Comme `verum run`, l’exécuteur de tests peut piloter soit l’interpréteur VBC
(Verum Bytecode), soit le binaire natif compilé en AOT. Ils se comportent à
l’identique sur les tests qui réussissent ; les différences portent sur le
signalement des modes d’échec et les performances :

|  | Interpréteur (`--interp`) | AOT (`--aot`, par défaut) |
|--|---------------------------|---------------------------|
| Mode d’exécution d’un test | compile le source vérifié → VBC → exécute dans le processus | compile le fichier → binaire natif → lance un processus |
| Démarrage | ~0 ms | chemin LLVM + lancement de processus (~200 ms la première fois) |
| Signalement de panique | énumération `Panic` Verum, diagnostics complets de l’interpréteur | code de sortie + stdout/stderr capturés |
| `@property` | Pris en charge (seul niveau prenant en charge les PBT — l’injection d’arguments par itération exige la construction de `Value` dans le processus) | rétrograde automatiquement vers l’interpréteur |
| Couverture (`--coverage`) | n/d | instrumentation par compteurs d’entrée par fonction (exportation non encore reliée) |
| Usage typique | itération locale rapide, reproduction de tests instables | CI, validation de release |

`--interp` et `--aot` s’exécutent tous deux directement sur l’archive
précompilée embarquée de la bibliothèque standard du binaire `verum`
(`runtime.vbca` et `runtime.core_metadata`), permettant aux binaires autonomes
du SDK d’exécuter les tests sans nécessiter de répertoire source `core/`
adjacent. Lorsque `[test].parallel = true`, `--test-threads` vaut par défaut `2`
sous `--aot` (pour limiter la mémoire LLVM concurrente) et le nombre de CPU de
l’hôte sous `--interp`.

`verum test --interp` vérifie les types et compile le fichier de test
sélectionné, la racine du cog (`src/lib.vr` ou `src/main.vr`, lorsqu’elle est
présente), ainsi que les modules frères de `src` qu’il importe. Une fonction
racine peut utiliser un type frère dans sa signature, appeler une fonction
frère, ou renvoyer une valeur calculée avec `@const`. Une incompatibilité de
types pointe vers la ligne fautive, même dans une fonction frère que le test
n’appelle jamais. Une racine mal formée arrête également le test avant
l’exécution. Les tests ignorés sélectionnés avec `--ignored` ou
`--include-ignored` passent par la même vérification.

Les options CLI sont identiques à celles de `verum run` :

```bash
verum test --interp                  # Niveau 0
verum test --aot                     # Niveau 1 (par défaut)
verum test --tier interpret          # forme longue, identique à --interp
```

Vous pouvez aussi fixer la valeur par défaut dans `verum.toml` :

```toml
[codegen]
tier = "interpret"     # niveau préféré à l’échelle du projet

[test]
parallel = true        # exécute les tests actifs sur un pool rayon
timeout_secs = 30      # tue les tests dépassant cette durée
deny_warnings = true   # compile avec -D warnings
coverage = false
```

## Filtrage {#filtering}

Tous les idiomes de `cargo test` / libtest :

```bash
verum test --filter my_module        # correspondance par sous-chaîne sur le nom
verum test --filter foo --exact      # exige une correspondance exacte
verum test --skip slow               # exclut par sous-chaîne (répétable)
verum test --include-ignored         # exécute aussi les entrées @ignore
verum test --ignored                 # exécute UNIQUEMENT les entrées @ignore
```

## Formats de sortie — `verum test` {#output-formats}

Une option change la présentation ; l’exécuteur collecte les résultats et émet
la sérialisation choisie. Les formats sont regroupés en deux familles :

**Pour lecture humaine** (`pretty` par défaut, alternative `terse`) :

```text
     Testing my_cog v0.1.0 (interpret)

running 4 tests (tier=interpret, parallel=false)
test arith.add        ... ok (0.21ms)
test arith.overflow   ... FAILED (0.35ms)
test math.commutative ... ok (0.24ms)
test math.unsupported ... ignored

failures:

  --- arith.overflow ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "overflow", pc: 15 }
    replay: verum test --filter 'arith.overflow' -Z test.property_seed=0x22e0bfe6f2e1b043

test result: FAILED. 2 passed; 1 failed; 1 ignored; 4 total; finished in 4ms
```

**Pour traitement automatisé** — supprime le préambule et émet un unique
document analysable :

| `--format …` | Consommateur |
|--------------|--------------|
| `json` | JSON délimité par des retours à la ligne avec un événement `suite`, un événement `test` nommé pour chaque résultat, et un événement `summary` final. |
| `junit` / `junit-xml` | JUnit XML 2.x — GitHub Actions, GitLab, Jenkins, CircleCI, Buildkite. |
| `tap` | TAP v13 avec blocs d’erreur YAML — méta-exécuteurs CI classiques, chaînes d’outils Perl, `prove`, et la plupart des tableaux de bord d’entreprise. |
| `sarif` | SARIF 2.1.0 — envois vers GitHub Code Scanning, tableaux de bord de sécurité Azure DevOps, pipelines d’agrégation d’analyse statique. |

Un test exécuté rapporte son `outcome` et sa `duration_ms`. Un refus de
compilation a pour issue `compile-error`. Son champ `error` contient le motif du
compilateur, incluant les codes et messages de diagnostic source lorsqu’ils sont
disponibles. Pour les déclarations d’appelables en conflit (par exemple
lorsqu’un fichier de test redéclare un utilitaire déjà défini dans
`src/main.vr`), `--interp` et `--aot` signalent tous deux les deux emplacements
physiques `file:line:column` dans les sorties `pretty` et `json`, sans exposer
d’identifiants internes de fonction. Les flux `stdout` et `stderr` capturés
apparaissent lorsqu’ils ne sont pas vides. Un échec AOT isolé inclut
l’`exit_code` ou le `signal` Unix du processus de test lorsqu’il est connu. Un
travailleur qui échoue avant de produire un statut de test natif signale sa
propre terminaison.

Exemple (abrégé) :

```bash
verum test --interp --format junit > target/test/results.xml
verum test --interp --format tap  | prove -
verum test --interp --format sarif > target/test/results.sarif
```

## Assertions {#assertions}

Issues de `core.base.panic` — importées automatiquement, sans formalité :

```verum
// Noyau
assert(cond, "optional message");
assert_eq(left, right);
assert_ne(left, right);

// Optional / Result
assert_some(value);
assert_none(value);
assert_ok(result);
assert_err(result);

// Ajoutées pour des tests de niveau référence
assert_approx_eq(left, right, tolerance = 1e-9);  // Comparaison de Float
assert_between(value, lo, hi);                    // intervalle inclusif
assert_is_sorted(&list);                          // ordre croissant
assert_contains(&list, &needle);                  // appartenance
assert_panics(|| { something_bad(); });           // attend une panique — VOIR LA NOTE CI-DESSOUS
```

Chaque assertion panique en cas d’échec avec un préfixe de message stable ;
l’exécuteur lit l’`InterpreterError.Panic` résultant ou le code de sortie `1`
du processus et classe le test comme échoué.

:::caution{title="`assert_panics` ne fonctionne pas actuellement"}
la panique qu’elle est censée intercepter la traverse de part en part, de sorte
qu’un corps qui panique fait échouer le test et qu’un corps qui ne panique pas
fait échouer l’assertion — il n’existe aucun corps pour lequel elle réussit.
Écrivez plutôt la loi de panique via `catch_unwind` :

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
assert(r.is_err());
```

Notez que le corps de la fermeture est une EXPRESSION. Un bloc se terminant par
une instruction — `|| { something_bad(); }` — ne lie pas le type de retour du
générique et est refusé avec `expected '_', found 'Unit'` ; terminez un tel bloc
par un `()` explicite. Par ailleurs, une trappe d’exécution n’est pas une
panique : la division par zéro avorte au lieu de dérouler la pile, donc
`catch_unwind` ne la voit pas.
:::

## Tests fondés sur les propriétés {#property-based-testing}

Les tests par propriétés prennent des paramètres typés. Le harnais synthétise des
générateurs à partir des types des paramètres (y compris les **types de
raffinement** — ainsi `Int{ it > 0 && it < 1024 }` est généré dans les bornes
sans effort), exécute la fonction 100 fois par défaut, et réduit tout échec à
un contre-exemple minimal.

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}

@property(runs = 10_000)
fn bounded_square(x: Int{ it > 0 && it <= 100 }) {
    let y = x * x;
    assert_between(y, 1, 10_000);
}
```

Une présentation approfondie dispose de sa propre page : **[Outillage → Tests par
propriétés](/fr/docs/tooling/property-testing)**.

## Tests paramétrés {#parametrised-tests}

Chaque `@test_case` fournit une ligne d’arguments. Vous pouvez omettre `@test`.
L’exécuteur attribue à chaque ligne un résultat distinct, de sorte qu’une
assertion en échec identifie les entrées exactes. Cet exemple définit quatre
lignes.

```verum
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
@test_case(100, -50, 50)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Si le fichier est enregistré sous `tests/prop_cases.vr`, `verum test --list`
inclut de `prop_cases::add_table[0]` à `prop_cases::add_table[3]`.

Fournissez un littéral par paramètre positionnel. Utilisez une fonction distincte
pour les tests `@property`.

- Les littéraux entiers doivent tenir à la fois dans le type du paramètre et
  dans tout suffixe explicite. `Int` est signé et codé sur 64 bits. Un
  paramètre `UInt64` peut recevoir `9223372036854775808u64`. Un paramètre `Byte`
  accepte des valeurs de 0 à 255.
- Les littéraux flottants doivent être finis. Un paramètre `Float32` ou un
  suffixe `f32` exige également un résultat fini en simple précision.
- Utilisez `true` ou `false` pour `Bool`. Un paramètre `Text` reçoit le contenu
  de la chaîne sans les guillemets englobants. Si un assistant attend `&Text`,
  acceptez `input: Text` et passez `&input` à l’assistant à l’intérieur du test.

La découverte rejette les arguments manquants, les littéraux hors plage et les
expressions telles que `1 + 2`. Une ligne ignorée peut rester en dehors d’une
exécution normale. L’exécuteur valide ses arguments lorsque vous listez les
tests, demandez la ligne par son nom exact ou la sélectionnez avec `--ignored`
ou `--include-ignored`. Les erreurs de syntaxe arrêtent toujours la découverte.

Les deux niveaux d’exécution vérifient les types de l’appel pour chaque ligne
sélectionnée. Pour n’exécuter que la troisième ligne ci-dessus, utilisez
`verum test --exact --filter 'prop_cases::add_table[2]'`. Le filtrage limite
les appels générés par l’exécuteur. Des erreurs de type dans les corps des
fonctions actives du fichier de test peuvent encore empêcher la compilation.

## Couverture {#coverage}

```bash
verum test --coverage
```

Instrumente chaque binaire de test avec un compteur d’entrée par fonction et
indique combien de fonctions ont été instrumentées.

:::caution{title="L’exportation n’est pas encore implémentée"}
`--coverage` modifie bel et bien le code généré — le binaire embarque un tableau
de compteurs incrémenté à chaque entrée de fonction — mais rien ne l’écrit sur
disque. Les deux moitiés tiennent chacune en un `grep`. L’instrumentation est
réelle :

```
grep -rn __verum_coverage_counters crates/ --include='*.rs'
# quatre occurrences, et les numéros de ligne ne sont volontairement pas inscrits ici :
#   verum_codegen/src/llvm/vbc_lowering.rs   deux fois — le tableau est créé,
#                                            et il est incrémenté
#   verum_codegen/tests/llvm_codegen_tests.rs  un test le verrouille dans l’IR
#   verum_cli/src/commands/test.rs             le nomme dans un commentaire
```

(Ce bloc citait autrefois des numéros de ligne. Après vérification, le site
d’incrémentation s’était déplacé de trente-sept lignes et une quatrième occurrence
était apparue — ce qui est le sort normal d’un numéro de ligne en prose, et la
raison pour laquelle le `grep` fait foi.)

L’exportation, elle, ne l’est pas :

```
grep -rn 'profraw\|profdata\|instrprof' crates/ --include='*.rs'
# deux occurrences, toutes deux dans UN seul commentaire de verum_cli disant qu’ils
# n’existent pas — il n’y a aucune machinerie, seulement la note signalant son absence
```

Cette seconde sortie mérite d’être lue attentivement : les mots sont présents
*parce qu’un* commentaire indique qu’ils manquent. Une empreinte d’ABSENCE est
une preuve ; une empreinte de PRÉSENCE ne l’est pas. Les compteurs vivent dans
le processus en cours d’exécution et disparaissent avec lui : il n’y a donc rien
que `llvm-cov` puisse lire.

Cette page décrivait précédemment une couverture basée sur les sources LLVM et
un fichier `default.profdata` qui « fonctionne avec chaque outil LLVM ». Ce
n’était jamais ce qu’émettait le compilateur — l’instrumentation est un tableau
de compteurs spécifique, pas `-instrument-coverage`.
:::

## Tests de performance {#benchmarking}

`verum bench` fait pendant à `verum test` : il découvre les fonctions `@bench`
sous `src/`, `tests/`, `benches/`, compile chacune d’elles et les mesure selon
la convention d’échantillonnage pilotée par budget de Criterion.

```bash
verum bench                                            # valeurs par défaut
verum bench --interp                                   # Niveau 0
verum bench --filter hot_path                          # filtre
verum bench --warm-up-time 0.5 --measurement-time 3.0  # ajuste les budgets
verum bench --save-baseline main
verum bench --baseline main --noise-threshold 2.0      # différentiel de régression
verum bench --format json | tee target/bench/latest.json
```

Chaque test de performance rapporte :

- **Médiane** (indicateur principal), **moyenne**, **écart-type**, **min**,
  **MAD** (écart absolu médian).
- **IC bootstrap à 95 %** pour la médiane (1 000 rééchantillonnages) — affiché
  sous la forme `±X%` pour distinguer une vraie régression du bruit.
- **Clôtures de Tukey pour les valeurs aberrantes** (1,5 × IQR et 3 × IQR) —
  rapportées sous forme de décompte (ratio `N/M` entre valeurs aberrantes et
  échantillons), sans suppression silencieuse.

Les références (*baselines*) sont des fichiers JSON sous `target/bench/` qui
incluent le vecteur complet d’échantillons, vous permettant d’effectuer toute
analyse hors ligne.

La détection de régression utilise à la fois un seuil de bruit ET le
recouvrement des IC à 95 % — un écart principal inférieur au seuil OU des IC
qui se chevauchent sont signalés comme *bruit* ; seuls les changements sans
chevauchement au-dessus du seuil sont marqués comme *plus lent* ou *plus rapide*.

## Base de régressions (PBT) {#regression-database-pbt}

Lorsqu’une `@property` échoue, la graine ayant produit l’échec est enregistrée
dans `target/test/pbt-regressions.json`. Chaque exécution suivante **rejoue
d’abord ces graines** avant d’en tirer de nouvelles. Deux propriétés utiles en
découlent :

1. **Les instabilités deviennent reproductibles.** Un échec à une chance sur un
   million qui a touché une graine précise devient désormais un élément permanent
   de la suite de tests jusqu’à ce que vous le corrigiez.
2. **Élagage automatique après correction.** Lorsqu’une graine rejouée réussit
   désormais, le bogue qu’elle capturait a disparu — l’entrée est retirée
   automatiquement de la base.

Chaque échec affiche une commande de rejeu sur une ligne :

```text
replay: verum test --filter 'my_mod.prop' -Z test.property_seed=0x…
```

Copiez-collez cette commande dans un terminal pour reproduire exactement
l’échec, sans aucune archéologie Git.

## Configuration du projet (`verum.toml`) {#project-configuration-verum-toml}

Clés liées aux tests :

```toml
[test]
parallel = true              # pool de threads rayon pour les tests actifs
timeout_secs = 30            # 0 = aucune limite
deny_warnings = false        # -D warnings lors de la compilation par test
coverage = false             # couverture toujours active pour ce projet

[codegen]
tier = "aot"                 # niveau par défaut pour run/test/bench
```

Consultez **[Référence → `verum.toml`](/fr/docs/reference/verum-toml)** pour le
schéma complet du manifeste.

## Ce que `verum test` couvre aujourd’hui {#what-verum-test-covers-today}

Un résumé par capacité de ce que l’exécuteur propose, afin que vous puissiez
planifier votre stratégie de test d’un coup d’œil :

| Capacité | Ce qu’elle vous apporte |
|----------|-------------------------|
| `@test`, `@test_case`, `@property` | Trois formes de tests — unitaire, paramétré, aléatoire — pilotées depuis une unique CLI |
| Assertions étendues | `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, ainsi que `catch_unwind` pour les paniques attendues — chacune affichant des diagnostics structurels, pas seulement *« assertion failed »* |
| Exécuteur de propriétés | Réduction intégrée de style Hedgehog, générateurs guidés par types de raffinement, rejeu par graine, base de régressions à élagage automatique |
| Intégration CI | Formats de sortie JUnit XML, TAP v13, SARIF 2.1.0, NDJSON — tous dotés de schémas stables |
| Couverture | `verum test --coverage` instrumente les binaires de test AOT avec des compteurs d’entrée par fonction (l’exportation de profils vers des outils externes n’est pas encore implémentée) |
| Harnais de performance | Budgets temporels de style Criterion, IC bootstrap à 95 %, classification des valeurs aberrantes de Tukey, sauvegarde / chargement / comparaison de références |

Le reste de cette page détaille chacun de ces points.

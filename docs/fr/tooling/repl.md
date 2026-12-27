---
sidebar_position: 6
title: "REPL"
description: "Session de terminal interactive Verum reposant sur le vérificateur de types complet, la bibliothèque standard, le prélude de script et l’interpréteur VBC."
locale: "fr"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/fr/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` offre une session de terminal interactive reposant sur le pipeline complet de compilation Verum, la bibliothèque standard intégrée, le prélude de script à la demande et l’interpréteur VBC. Utilisez [Studio](/fr/docs/tooling/studio) lorsque vous souhaitez un espace de travail graphique avec navigation de projet, diagnostics d’éditeur et résultats enregistrés.

## Démarrage rapide {#quick-start}

Exécutez cette fonction autonome dans un fichier ou collez `fib` directement dans `verum repl`
pour évaluer des expressions de manière interactive :

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Lancement {#launching}

```bash
verum repl
```

Saisissez directement des expressions, des liaisons ou des déclarations à l’invite :

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Les expressions pures s’évaluent et affichent leur valeur automatiquement. Les appels d’affichage explicites (`print(...)`, `println(...)`) et les instructions de contrôle s’exécutent sans doublon d’affichage.

## Expressions, liaisons et redéfinition {#expressions-bindings-and-redefinition}

- **Liaisons d’exécution persistantes** : les liaisons `let` (`let x = ...`, `let mut count = 0`) persistent d’une invite à l’autre pour toute valeur d’exécution (`List`, `Map`, `Text`, enregistrements, fermetures et valeurs extraites via `?`) sans annotation de type obligatoire. Ressaisir `let x = ...` masque proprement la liaison précédente.
- **Déclarations redéfinissables** : les éléments de premier niveau `fn`, `type`, `protocol`, `const`, `static`, `implement`, `context` et `mount` sont conservés dans la session. Redéfinir un `fn`, `type`, `protocol`, `const` ou `static` nommé remplace proprement la définition précédente sans erreur de symbole dupliqué.
- **Les erreurs ne corrompent pas la session** : toute erreur de syntaxe, de typage ou d’exécution annule la cellule en échec tout en préservant l’état valide précédent.
- **Prélude de script à la demande** : les utilitaires de script (`args`, `env`, `read_file`, `write_file`, `json`, `toml`, `Regex`, `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) sont disponibles automatiquement sans `mount` manuel.

## Édition interactive et saisie multiligne {#interactive-editing-and-multi-line-input}

Sur les terminaux Unix interactifs, `verum repl` intègre une édition de ligne native :

- **Curseur et édition** : flèches gauche/droite, Début (`Ctrl-A`), Fin (`Ctrl-E`), Retour arrière, Suppr, effacer jusqu’à la fin (`Ctrl-K`), effacer jusqu’au début (`Ctrl-U`), supprimer le mot (`Ctrl-W`), effacer l’écran (`Ctrl-L`) et annuler la ligne (`Ctrl-C`).
- **Historique persistant** : les flèches haut/bas parcourent l’historique conservé d’une session à l’autre dans `~/.verum/repl_history`.
- **Complétion par Tab** : complète les `:commandes`, mots-clés Verum, noms du prélude de script et liaisons ou déclarations actives de la session.
- **Repli non-TTY** : lorsque `stdin` est redirigé depuis un fichier ou un tube, le REPL bascule automatiquement sur une lecture de ligne simple sans séquences d’échappement.

L’invite passe à `...` tant que des parenthèses `()`, crochets `[]` ou accolades `{}` restent ouverts (en ignorant les délimiteurs dans les chaînes et commentaires). Utilisez `:clear` ou `Ctrl-C` pour effacer un tampon multiligne en cours.

## Commandes (`:`) {#commands}

| Commande | Action |
| --- | --- |
| `:help`, `:h` | Afficher l’aide des commandes et des exemples. |
| `:quit`, `:q`, `:exit` | Quitter la session REPL et enregistrer l’historique. |
| `:type`, `:t <expr>` | Inférer et afficher le type Verum de `<expr>` via le vérificateur de types. |
| `:load`, `:l <file>` | Analyser, valider et charger les déclarations d’un fichier `.vr` dans la session. |
| `:time <expr>` | Évaluer `<expr>` et afficher les durées de compilation et d’exécution. |
| `:bindings`, `:b` | Lister les `mount`, déclarations et liaisons `let` actifs de la session. |
| `:history` | Afficher l’historique récent des commandes de la session. |
| `:source` | Afficher le code source assemblé de la session. |
| `:status` | Afficher l’état du pipeline et un résumé de la session. |
| `:clear`, `:c` | Effacer le tampon multiligne en attente. |
| `:reset`, `:r` | Effacer toutes les liaisons, déclarations et saisies en cours. |

Une évaluation réussie dans le REPL est une preuve d’exécution, et non une preuve formelle. Utilisez la [vérification CLI](../verification/gradual-verification.md) pour vérifier formellement les contrats de fonctions.

## Options CLI et surcharges de fonctionnalités du langage {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Drapeau | Effet |
| --- | --- |
| `--preload FILE` | Analyse, valide et charge les déclarations de `FILE` avant d’afficher la première invite. |
| `--skip-verify` | Démarre la session en mode de vérification à l’exécution au lieu du mode automatique, en ignorant la décharge statique de preuves pour accélérer l’itération interactive. |
| `--tier interpret\|aot\|check` | Remplace `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Remplace `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Remplace `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Active/désactive la génération de code GPU et la sélection du backend. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Active/désactive les portes de fonctionnalités du système de types (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Remplace les contraintes de sûreté (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Désactive l’évaluation à la compilation ou l’expansion `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Configure les drapeaux d’intégration DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Surcharge répétable de style manifeste appliquée par-dessus les drapeaux de haut niveau (par exemple `-Z types.universe_polymorphism=true` ou `-Z runtime.cbgr_mode=checked`). |

`verum repl` synthétise un ensemble de fonctionnalités de référence de profil Application et applique les drapeaux de haut niveau suivis des surcharges `-Z` (`-Z` l’emportant en cas de conflit).

## Préchargement de fichiers {#preloading-files}

Chargez des déclarations avant la première invite avec `--preload`, ou dynamiquement en cours de session avec `:load` :

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Exécuter des scripts hors du REPL {#running-scripts-outside-the-repl}

Pour les commandes en une ligne, les flux `stdin` ou les fichiers scripts sans ouvrir de session interactive, utilisez `verum -e '<expr>'`, `verum -`, `verum script.vr` ou `verum watch script.vr`. Voir [mode script](../getting-started/script-mode.md) et [Votre première heure](../getting-started/first-hour.md).

## Voir aussi {#see-also}

- [Studio](./studio.md)
- [Référence CLI](../reference/cli-commands.md)
- [Mode script](../getting-started/script-mode.md)

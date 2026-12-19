---
sidebar_position: 6
title: REPL
description: "Une session terminal pour les déclarations Verum et la sortie explicite de programme."
locale: "fr"
canonicalId: "tooling/repl"
canonicalSha256: "4c70a1e390832041"
slug: "/fr/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` fournit une session terminal orientée ligne adossée au compilateur
et à l’interpréteur VBC (Verum Bytecode). Utilisez [Verum Studio](/fr/docs/tooling/studio)
pour un espace de travail graphique avec navigation de projet, diagnostics
d’éditeur et résultats enregistrés.

## Lancement {#launching}

```bash
verum repl
```

Saisissez une déclaration, puis utilisez-la dans une invite ultérieure :

```text
verum[1]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[2]> print(twice(21));
42
verum[3]> :quit
Goodbye!
```

Utilisez des instructions `print(...)` explicites pour inspecter les résultats.
Les expressions nues s’exécutent actuellement sans afficher automatiquement leur
valeur.

## Expressions et définitions {#expressions-and-definitions}

Les déclarations sont accumulées sous forme de source et recompilées pour les
opérations suivantes. Une déclaration réussie devient disponible aux invites
suivantes. Une déclaration en échec n’est pas ajoutée à la session.

Un `let` au niveau de l’invite est promu en déclaration de session : une liaison
non annotée devient `const`, tandis qu’une liaison dotée d’un type explicite
devient `static`. Cela ne fournit pas une variable locale mutable ordinaire
persistant d’une invite à l’autre. Utilisez un script ou une application lorsque
l’ordre d’exécution et un état d’exécution persistant importent.

## Saisie multi-ligne {#multi-line-input}

L’invite passe à `...` tant que des délimiteurs restent ouverts. Complétez la
saisie pour la soumettre, ou utilisez `:clear` pour abandonner le tampon en
attente. Il s’agit d’une saisie ligne par ligne basique plutôt que d’un éditeur
complet ; Verum Studio fournit le flux d’édition graphique.

## Commandes (`:`) {#commands}

| Commande | Action |
| --- | --- |
| `:help`, `:h` | Afficher l’aide des commandes. |
| `:quit`, `:q`, `:exit` | Terminer la session. |
| `:clear`, `:c` | Abandonner le tampon multi-ligne en attente. |
| `:reset`, `:r` | Effacer les déclarations accumulées et le tampon en attente. |
| `:source` | Afficher la source des déclarations accumulées. |
| `:status` | Afficher les informations du pipeline et de la session. |

Il n’existe pas de commandes `:verify`, `:load`, `:save`, `:type` ni de
profilage dans ce REPL terminal. Enregistrez un programme complet et utilisez la
[vérification CLI](../verification/gradual-verification.md) pour les contrats de
fonctions. Une évaluation réussie dans le REPL est une preuve d’exécution, pas
une preuve formelle.

## Rejeu de session {#session-replay}

Pour charger des déclarations avant la première invite, enregistrez ceci dans `helpers.vr` :

```verum
fn twice(value: Int) -> Int {
    value * 2
}
```

```bash
verum repl --preload helpers.vr
```

Saisissez ensuite `print(twice(21));` pour afficher `42`. Le préchargement valide
et ajoute les déclarations du module ; il ne s’agit ni d’un rejeu de notebook
ni d’un historique d’exécutions antérieures.

## Exécuter un script (sans REPL) {#running-a-script-no-repl}

Utilisez `verum script.vr` pour un fichier commençant par un shebang de script,
ou `verum run --interp app.vr` pour une application déclarant `fn main()`.
Consultez [mode script](../getting-started/script-mode.md) et
[Votre première heure](../getting-started/first-hour.md) pour des exemples
complets.

## Utiliser le REPL par programmation {#using-the-repl-programmatically}

Le REPL terminal est implémenté par le composant Rust `verum_compiler::Repl`.
Il n’existe aucun module de bibliothèque standard `core.eval.repl` qu’un
programme Verum puisse monter.

## Voir aussi {#see-also}

- [Studio](./studio.md)
- [Référence CLI](../reference/cli-commands.md)
- [Mode script](../getting-started/script-mode.md)

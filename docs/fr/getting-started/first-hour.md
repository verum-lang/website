---
sidebar_position: 2
title: "Votre première heure"
description: "Ouvrir un espace de travail Studio, exécuter un programme et un script, et vérifier un contrat de fonction borné."
locale: "fr"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/fr/docs/getting-started/first-hour"
---

# Votre première heure avec Verum {#your-first-hour-with-verum}

Utilisez Studio pour éditer et inspecter votre code source, puis utilisez la même chaîne d'outils Verum pour l'exécuter et vérifier un contrat de fonction. Chaque exemple ci-dessous est un fichier complet.

## Ouvrir un espace de travail {#open-a-workspace}

[Installez Verum](/fr/docs/getting-started/installation), créez un répertoire vide et ouvrez-le :

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Ouvrez l'URL affichée par la commande. Conservez son identifiant de session privé. Si votre installation n'inclut pas la commande Studio, suivez les [instructions de compilation autonome de Studio](/fr/docs/tooling/studio#start-a-workspace).

Studio présente un explorateur de fichiers, un éditeur et un panneau de résultats. Survolez une icône d'action pour voir son libellé et son raccourci. Ouvrez les paramètres (Settings) pour modifier la langue de l'interface ou les raccourcis clavier. Studio s'exécute localement et exécute les programmes avec les permissions de votre compte ; utilisez un espace de travail dont vous avez confiance dans le code.

## Exécuter un programme complet {#run-a-complete-program}

Enregistrez le code suivant sous `main.vr` dans votre espace de travail, actualisez l'explorateur et ouvrez-le :

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Choisissez **Check source** (le bouton **Check**), puis **Run source**
(**Run**). Le programme affiche `49`. Lorsque l'éditeur a le focus,
`Commande/Ctrl + Maj + Entrée` exécute **Check source** et
`Commande/Ctrl + Entrée` exécute **Run source**. Les deux actions utilisent le
tampon soumis de l'éditeur, si bien qu'une modification non enregistrée peut
avoir son propre résultat. `Commande/Ctrl + S` enregistre le source sur le
disque.

Les commandes de terminal équivalentes utilisent le fichier enregistré :

```bash
verum check main.vr
verum run --interp main.vr
```

Remplacez l'argument par `8` et relancez l'exécution : la sortie devient `64`. Vérifiez l'identité du source et le statut de l'exécution sélectionnée dans Results avant d'utiliser un résultat antérieur pour évaluer votre code actuel. Une exécution réussie établit ce qui s'est passé pour cette entrée ; elle ne prouve pas la fonction pour tout entier.

## Expérimenter avec un script {#experiment-with-a-script}

Enregistrez ceci sous `experiment.vr` et ouvrez-le dans Studio :

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Choisissez **Run source** (**Run**) pour afficher `42`. Le shebang sélectionne l'analyse syntaxique en mode script, ce qui autorise les instructions au niveau supérieur sans `fn main()`. Le même script enregistré s'exécute directement :

```bash
verum experiment.vr
```

Les scripts partagent le langage et la bibliothèque standard de Verum avec les applications. Consultez le [mode script](/fr/docs/getting-started/script-mode) pour les arguments, les permissions et les moteurs d'exécution.

## Vérifier un contrat borné {#verify-a-bounded-contract}

Enregistrez ce programme complet sous `increment.vr` :

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

La précondition limite les entrées acceptées à l'intervalle de `0` à `99`, où l'ajout de un ne peut pas provoquer de débordement sur `Int`. La postcondition exige que la valeur retournée soit supérieure à l'entrée. Dans le terminal, demandez la vérification de cette fonction :

```bash
verum verify increment.vr --function increment --timeout 15
```

La ligne de synthèse indique séparément chaque catégorie de résultat — pour ce
fichier :
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(où `1 without obligations` correspond à `main`). Vérifiez que `proved` vaut
`1` et que `failed`, `timeout` et `skipped` valent tous `0`. Il s'agit d'un
résultat du moteur de vérification formelle pour la fonction sélectionnée et son
contrat déclaré, selon le modèle du vérificateur. Ce n'est pas une preuve de
l'application entière, du compilateur ou de tout le comportement à
l'exécution. Un dépassement de délai ou une obligation ignorée ne constitue pas
une preuve réussie.

Remplacez `value + 1` par `value - 1` et exécutez la même commande de vérification. La postcondition échoue ; le rapport fournit un contre-exemple et la commande se termine avec un code d'échec. Rétablissez l'implémentation d'origine avant de continuer.

L'action **Check a declaration** de Studio (`Alt + Maj + Entrée`) vérifie les déclarations **Logical theorem** et les déclarations **Finite function contract** (fonctions booléennes et sur variantes sans champ). Utilisez la commande CLI `verum verify` ci-dessus pour les contrats de fonctions en arithmétique entière tels que `increment` ; la vérification de module et une exécution réussie ne remplacent pas la vérification formelle.

## Poursuivre l'apprentissage {#continue-learning}

- [Tour du langage](/fr/docs/getting-started/tour) — types, fonctions et flux de contrôle.
- [Studio](/fr/docs/tooling/studio) — navigation dans le projet, diagnostics, modifications d'agent relues et résultats liés au code source.
- [REPL](/fr/docs/tooling/repl) — une session en terminal pour de courtes expérimentations.
- [Vérification graduelle](/fr/docs/verification/gradual-verification) — contrats et niveaux de vérification.

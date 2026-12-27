---
sidebar_position: 4
title: Dépannage
description: Erreurs courantes et comment les résoudre.
locale: "fr"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/fr/docs/guides/troubleshooting"
---

# Dépannage {#troubleshooting}

Recettes courtes pour les erreurs courantes. Pour un code de diagnostic spécifique, exécutez
`verum explain E####` (par exemple, `verum explain E310` ou
`verum explain E0601`).

## Démarrage rapide {#quick-start}

Veillez à ce que vos expressions `match` restent exhaustives sur toutes les
variantes d’un type somme afin que le compilateur ne lève jamais `E0601` :

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Triage rapide — du symptôme à la commande {#symptom-to-command}

| Symptôme | Première commande à exécuter | Ce qu’elle vous indique |
|---|---|---|
| Erreur de syntaxe, d’import (`mount`) ou de type | `verum check` | Diagnostics frontend rapides sans génération de code ni édition de liens |
| Code d’erreur inconnu (`E####` / `W####`) | `verum explain E####` | Explication de la règle, exemple minimal reproductible et modèle de correction |
| Échec de raffinement / `requires` / `ensures` | `verum verify` (ou `verum verify --dump-smt <DIR>`) | Affiche les contre-exemples concrets du solveur et extrait en option les requêtes `.smt2` |
| Erreur d’échappement `&checked T` (`E310`) ou vérification CBGR inattendue | `verum analyze --escape` | Rapport d’analyse d’échappement expliquant pourquoi une référence est restée au Niveau 0 |
| Plantage du compilateur ou rapport d’erreur interne | `verum diagnose show` | Inspecte le paquet de plantage local capturé et les traces de contexte |
| Problème d’outillage, d’éditeur de liens ou d’environnement cible | `verum doctor` | Vérifie l’état de la chaîne d’outils, des cibles et des chemins d’environnement |

## Erreurs de compilation {#build-errors}

### Violation de raffinement ou de contrat {#refinement-or-contract-violation}

Lorsque `verum verify` détecte une postcondition ou une obligation de raffinement
violée, il affiche un rapport de vérification par fonction contenant l’obligation
en échec et un contre-exemple plutôt qu’un bloc d’erreur de compilation à la manière
de `rustc`. Consultez
[outillage → LSP](/fr/docs/tooling/lsp#diagnostics) pour un exemple capturé
de la sortie de diagnostic.

Pour satisfaire une précondition ou une obligation de raffinement au site d’appel :
1. Rétrécissez la valeur avec une garde avant l’appel (`if input != 0 { divide(10, input) }`), *ou*
2. Portez le raffinement sur le paramètre de l’appelant (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

L’analyse d’échappement n’a pas réussi à prouver qu’une référence `&checked T` reste
dans la durée de vie de sa cible (ou a détecté un emprunt conflictuel ou une
utilisation après déplacement). Soit :
1. Utilisez une référence gérée `&T` et acceptez la vérification CBGR (l’avertissement
   `W1009` indique les références conservées au niveau 0) ; *soit*
2. Restructurez l’appel afin que la cible de la référence soit prouvablement locale et
   sans échappement.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Ajoutez les branches `match` manquantes. Le compilateur signale quels motifs ne sont
pas couverts par l’expression `match`.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Chemin `mount` mal orthographié, ou la dépendance n’est pas déclarée dans
`verum.toml`. Exécutez `verum check` — il valide les importations et la résolution
des modules avant la génération de code.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Votre plateforme ne dispose pas d’éditeur de liens. Sur Debian/Ubuntu :
`apt install build-essential` ; sur Arch : `pacman -S base-devel` ; sur
macOS : `xcode-select --install`.

## Problèmes de vérification {#verification-issues}

### « Le moteur de vérification a expiré » {#the-verification-engine-timed-out}

Dans `verum.toml`, `[verify].solver_timeout_ms` vaut par défaut `10_000` ms
(10 s), avec des multiplicateurs de stratégie (`fast` 0,3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). En ligne de commande, `verum verify --timeout`
vaut par défaut `120` secondes. Causes courantes d’expiration :

- Quantificateur non borné : `forall x: Int. P(x)` → bornez-le — `forall x in 0..n. P(x)`.
- Forte non-linéarité : passez à `@verify(thorough)` ou exécutez
  `verum verify --solver portfolio` pour essayer plusieurs stratégies de vérification.
- Résultat obsolète en cache : exécutez `verum clean` et réessayez.

Augmentez par projet dans `verum.toml` :

```toml
[verify]
solver_timeout_ms = 30_000
```

### « Les moteurs de vérification sont en désaccord sur l’obligation » {#verification-backends-disagreed-on-obligation}

Une exécution de validation croisée à double moteur (`@verify(reliable)` ou
`@verify(certified)`) a constaté un désaccord entre deux moteurs indépendants. Capturez
le code source en échec accompagné de la trace de vérification et des requêtes
extraites afin que le problème puisse être analysé :

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### « Je vois que mon obligation est vraie, mais la vérification automatique n’y arrive pas » {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Trois leviers :
1. **Ajoutez un prédicat auxiliaire pur** qui nomme la propriété clé afin que le
   vérificateur puisse réutiliser le fragment plutôt que le dériver à nouveau.
2. **Fournissez un indice via `have`** dans un bloc de preuve :
   `have h: x < y by auto;`.
3. **Passez à `@verify(proof)`** (ou `@verify(certified)` lorsque vous avez
   aussi besoin d’un certificat de preuve exportable) et rédigez explicitement la preuve
   par tactiques.

### « Impossible de refléter une fonction reflétée — NotReflectable » {#cannot-reflect-a-reflected-function-notreflectable}

La fonction a enfreint la barrière de sûreté (pure + totale + fermée).
Vérifiez :
- Pure : pas d’E/S, pas de mutation, pas de contexte.
- Totale : couvre chaque entrée. Utilisez une mesure `decreases` sur la récursion.
- Fermée : aucune variable libre capturée depuis l’environnement.

Consultez [réflexion des raffinements → limitations](/fr/docs/verification/refinement-reflection).

## Problèmes d’exécution {#runtime-issues}

### « UseAfterFreeError » {#useafterfreeerror}

CBGR a intercepté une référence pendante ou un en-tête de génération/époque invalide.
`UseAfterFreeError` contient :
- Le nom du type cible (`type_name`).
- La génération et l’époque attendues (`expected_gen`, `expected_epoch`)
  par rapport à la paire `(actual_gen, actual_epoch)` observée (`actual`).
- Une `description` de diagnostic.

Cela indique généralement qu’un `&unsafe T` a été conservé au-delà de la durée de vie de sa
cible, qu’une arène a été réinitialisée alors qu’un descripteur était encore actif, ou qu’une
référence a survécu à son allocation. Relisez le commentaire `SAFETY` de chaque bloc `&unsafe`
et assurez-vous que l’invariant revendiqué est effectivement respecté.

### « Débordement de pile (stack overflow) » {#stack-overflow}

Récursion profonde. Au choix :
- Réécrivez sous forme itérative avec une liste de travail explicite.
- Augmentez la taille de pile des tâches lancées dans `verum.toml` :
  `[runtime] task_stack_size = 4_194_304` (`0` utilise la valeur par défaut du système d’exploitation).
- Utilisez un trampoline ou un style par passage de continuation (CPS) pour les chaînes
  d’appels mutuellement récursifs.

### « Tentative de panique pendant une panique » {#attempt-to-panic-during-panic}

Un destructeur (`fn drop`) a paniqué alors que le processus était déjà
en train de dérouler la pile. Rendez `drop` infaillible : absorbez ou journalisez les erreurs à l’intérieur,
ne les propagez pas.

### « Panique d’une tâche de nursery » {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Avec `on_error: cancel_all`, les tâches sœurs sont annulées et la nursery
renvoie `NurseryError.Panic(msg)`. Interceptez avec
`recover { NurseryError.Panic(msg) => ... }` si la panique est
récupérable ; sinon, laissez-la se propager.

## Problèmes de performance {#performance-issues}

### « Ma boucle critique est lente » {#my-hot-loop-is-slow}

Exécutez `verum analyze --escape` pour inspecter les taux de promotion CBGR et voir
pourquoi certaines références individuelles sont restées au niveau 0 :

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Un faible taux de promotion signifie que la plupart des références `&T` effectuent des vérifications à
l’exécution. Options :
1. Refactorisez pour que les références ne s’échappent pas — une itération sur une
   collection ou une tranche locale, par exemple.
2. Demandez explicitement `&checked T` ; le compilateur indiquera pourquoi il
   ne peut pas prouver la sûreté.
3. Pour les boucles internes avérées critiques, utilisez `&unsafe T` avec une justification
   `// SAFETY: ...`.

### « La compilation est lente » {#build-is-slow}

```bash
verum build --timings
```

affiche le temps par phase. Coupables habituels :
- Vérification des contrats et des raffinements sur un grand fichier contenant de nombreuses
  fonctions `@verify(formal)` : limitez la vérification formelle aux fonctions critiques,
  ou définissez des profils nommés `[verify.profiles.<name>]` dans
  `verum.toml` et sélectionnez-les avec `verum verify --verify-profile <name>`.
- Génération de code natif LLVM AOT sur un gros cog : augmentez `codegen_units` dans
  `[profile.release]` (plus de parallélisme, un peu moins d’inlining
  inter-unités).

### « Le binaire release est trop volumineux » {#release-binary-too-large}

Réglez l’optimisation release et le LTO dans `verum.toml` :

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Supprimez les symboles à la compilation via les options de la CLI :

```bash
verum build --release --lto full --strip
```

Extrayez le VBC avec `verum build --emit-vbc` et inspectez le désassemblage
`.vbc.txt` généré pour repérer les fonctions surdimensionnées (une expansion de macros trop large
en est une cause fréquente).

## Problèmes de chaîne d’outils {#toolchain-issues}

### « verum: command not found » après installation {#verum-command-not-found-after-install}

L’installateur place le binaire dans `~/.verum/bin`. Ajoutez-le à `PATH` :

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### « verum.toml not found » {#verum-toml-not-found}

Vous exécutez `verum build` en dehors d’un répertoire de projet. Faites un
`cd` dans le répertoire du projet, ou passez le chemin du projet (ou du fichier `.vr`)
en argument positionnel : `verum build path/to/project`.

### « Le LSP ne répond pas » {#lsp-not-responding}

Dans votre éditeur, inspectez le canal de sortie Verum Language Server (par
exemple, Output → Verum Language Server dans VS Code, ou `:LspLog` dans
Neovim). Causes habituelles :
- Mauvais binaire `verum` dans le `PATH` ; vérifiez `verum --version`.
- Espace de travail sans `verum.toml` ; le LSP a besoin d’une racine de projet.
- Projet très volumineux à la première ouverture ; l’indexation initiale peut prendre plusieurs dizaines
  de secondes.

### « `@verify(proof)` ou `@verify(certified)` exige un terme de preuve » {#verify-proof-or-verify-certified-needs-a-proof-term}

Les stratégies qui exigent des termes de preuve vérifiés par le noyau rejettent les déclarations
dont les obligations ne peuvent pas être déchargées sans corps de preuve. Commencez par
`proof by auto;` sur le théorème ou le lemme, puis affinez étape par étape à l’aide de
tactiques (`have`, `induction`, `rewrite`, `smt`). Consultez
[vérification → preuves](/fr/docs/verification/proofs).

## Problèmes d’empaquetage {#packaging-issues}

### « Incompatibilité de somme de contrôle de l’archive de publication » {#publication-archive-checksum-mismatch}

Le client calcule le hachage des octets exacts de l’archive source et compare le résultat avec
la somme de contrôle figurant dans les métadonnées de publication avant d’envoyer une requête HTTP. Recréez
l’archive et ses métadonnées ensemble, et assurez-vous que l’archive ne change pas
entre le calcul de son empreinte et son téléversement.

Un conflit de version dans le registre est une réponse distincte du serveur. Consultez
[publication](/fr/docs/tooling/cog-packages#publishing) pour les vérifications côté client et
les limites d’intégration du registre.

### « Conflit de versions de dépendances » {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Alignez les contraintes de version dans `[dependencies]` entre les cogs (par
exemple en mettant à niveau `cog-a` vers une version compatible `2.0` ou en sélectionnant
une version compatible de `cog-b`), puis actualisez `Verum.lock` avec
`verum deps update`.

## Plantages du compilateur (paniques, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Si `verum` plante — panique ou se termine par `[1] … segmentation fault` —
la chaîne d’outils a déjà capturé les détails. Ne relancez pas avec
une journalisation personnalisée ; lisez simplement le rapport que le rapporteur vient d’écrire.

### Localiser le rapport {#locate-the-report}

```bash
verum diagnose list
```

Chaque ligne indique le chemin du rapport, son type (`panic` ou signal fatal),
le message, l’identité de compilation et la *dernière phase connue* du pipeline de
compilation. Cette phase suffit généralement à catégoriser le plantage.

### Lire le rapport le plus récent {#read-the-most-recent-report}

```bash
verum diagnose show                       # format lisible complet
verum diagnose show --json                # format structuré
verum diagnose show --scrub-paths         # sûr pour un partage public
```

Le rapport contient :

- la commande `verum …` exacte, le répertoire courant (`cwd`) et l’environnement filtré ;
- l’identité de compilation (version de `verum`, SHA git, profil, cible,
  version de `rustc`) — suffisante pour permettre à quiconque de reproduire la compilation ;
- un fil d’Ariane jusqu’à la phase en échec
  (par ex. `compiler.phase.generate_native`, `compiler.phase.verify`) ;
- une trace d’appel Rust.

Si la trace d’appel n’affiche que des symboles LLVM décorés, recompilez avec le
profil `release-debug-tables` et réessayez — les tables de lignes sont placées dans un
paquet `.dSYM` / `.dwp` externe et le rapporteur les récupère
automatiquement :

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # reproduire le plantage
verum diagnose show                              # file:line est maintenant résolu
```

### Signaler un problème {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz à joindre
verum diagnose submit --dry-run                  # ou laisser gh s’en charger
```

`submit` compose un ticket GitHub via la CLI `gh`, prérempli
avec le résumé du dernier rapport (chemins nettoyés). Consultez
**[Outillage → Diagnostics de plantage](/fr/docs/tooling/diagnostics)** pour le
flux complet.

## Obtenir plus d’aide {#getting-more-help}

- `verum explain E####` — explication détaillée d’un code de diagnostic.
- [Diagnostics de plantage](/fr/docs/tooling/diagnostics) — rapports,
  fils d’Ariane, gestion des signaux.
- [Glossaire](/fr/docs/reference/glossary) — définition de chaque terme.
- [FAQ](/fr/docs/guides/faq) — questions conceptuelles courantes.
- Discussions GitHub sur le dépôt du projet
- IRC / Matrix : #verum sur libera.chat

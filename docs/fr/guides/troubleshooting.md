---
sidebar_position: 4
title: Dépannage
description: Erreurs courantes et comment les résoudre.
locale: "fr"
canonicalId: "guides/troubleshooting"
canonicalSha256: "8cab7c3adac74881"
slug: "/fr/docs/guides/troubleshooting"
---

# Dépannage {#troubleshooting}

Recettes courtes pour les erreurs courantes. Pour un code d’erreur spécifique, exécutez
`verum explain V####`.

## Erreurs de compilation {#build-errors}

### Raffinement violé au site d’appel {#refinement-violated-at-call-site}

**Cette section présentait auparavant une transcription fabriquée pour cette
erreur et a été corrigée plutôt que rapiécée.** Testé directement :
une fonction exigeant `b != 0`, appelée avec un littéral `0`, a renvoyé
`Proved` sous `verum verify` — et non un échec. L’affirmation
sous-jacente (« le solveur SMT rejette une obligation non établie au site d’appel »)
ne se reproduit donc pas actuellement, indépendamment de la forme qu’aurait la sortie
d’échec. Si vous rencontrez un cas réel de ce problème, la véritable
sortie de `verum verify` est un rapport par fonction avec un contre-exemple
brut, et non un bloc `error[...]` ancré sur le code source — consultez
[outillage → LSP](/fr/docs/tooling/lsp#diagnostics) pour un exemple capturé
du format réel (pour une postcondition, et non une précondition — cette
moitié est confirmée indépendamment).

Si le rétrécissement de la valeur avant l’appel (`if input != 0 { divide(10,
input) }`) ou le passage du type du paramètre à `Int { self != 0 }`
ne résout pas ce que vous observez, vous avez trouvé un comportement qui
mérite d’être signalé plutôt qu’un schéma connu.

### `[V5201]: cannot prove reference is safe for &checked T` {#v5201-cannot-prove-reference-is-safe-for-checked-t}

L’analyse d’échappement n’a pas réussi à promouvoir un `&T` en `&checked T`. Soit :
1. Supprimez `checked` — acceptez la vérification (1,2–1,7 ns) ; *soit*
2. Restructurez l’appel afin que la cible de la référence soit prouvablement locale.

### `[V4101]: non-exhaustive patterns` {#v4101-non-exhaustive-patterns}

Ajoutez les branches manquantes. Le compilateur affiche ce qui manque :

```
note: pattern `Err(ConnectionError.Timeout { .. })` not covered
```

### `[V1001]: `mount` target not found` {#v1001-mount-target-not-found}

Chemin mal orthographié, ou la dépendance n’est pas déclarée dans `verum.toml`. Exécutez
`verum check` — il valide les imports avant de compiler.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

Votre plateforme ne dispose pas d’éditeur de liens. Sur Debian/Ubuntu :
`apt install build-essential` ; sur Arch : `pacman -S base-devel` ; sur
macOS : `xcode-select --install`.

## Problèmes SMT {#smt-issues}

### « Le solveur a expiré » {#the-solver-timed-out}

Le délai d’expiration par défaut est de 5 s par obligation. Causes :
- Quantificateur non borné : `forall x: Int. P(x)` → bornez-le — `forall x in 0..n. P(x)`.
- Forte non-linéarité : passez à `@verify(thorough)` — met en concurrence
  l’adaptateur par défaut avec un adaptateur doté de CAD (meilleur en arithmétique non linéaire).
- Résultat obsolète en cache : exécutez `verum clean` et réessayez.

Augmenter par projet : `verum.toml [verify] solver_timeout_ms = 30_000`.

### « Les solveurs sont en désaccord sur l’obligation » {#solvers-disagreed-on-obligation}

Une exécution en portefeuille a constaté un désaccord entre deux adaptateurs. Très rare — généralement un
bogue du solveur. Signalez-le avec le code source en échec et la trace du prouveur
(`VERUM_TRACE_PROOFS=1 verum verify …`)
afin que l’équipe Verum puisse le remonter en amont.

### « Je vois que mon obligation est vraie, mais le solveur n’y arrive pas » {#i-can-see-my-obligation-is-true-but-the-solver-can-t}

Trois leviers :
1. **Ajoutez un prédicat auxiliaire pur** qui nomme le prédicat clé. Le solveur
   peut réutiliser ce fragment au lieu de le dériver à nouveau.
2. **Fournissez un indice via `have`** dans un bloc de preuve :
   `have h: x < y by auto;`.
3. **Passez à `@verify(certified)`** et rédigez la preuve manuellement.

### « Impossible de refléter une fonction reflétée — NotReflectable » {#cannot-reflect-a-reflected-function-notreflectable}

La fonction a enfreint la barrière de sûreté (pure + totale + fermée).
Vérifiez :
- Pure : pas d’E/S, pas de mutation, pas de contexte.
- Totale : couvre chaque entrée. Utilisez une mesure `decreases` sur la récursion.
- Fermée : aucune variable libre capturée depuis l’environnement.

Consultez [réflexion des raffinements → limitations](/fr/docs/verification/refinement-reflection).

## Problèmes d’exécution {#runtime-issues}

### « UseAfterFreeError » {#useafterfreeerror}

Le mécanisme CBGR a intercepté une référence pendante. L’erreur contient :
- L’adresse du pointeur.
- La génération + époque attendue par rapport à celle observée.
- Une trace de pile à la création et lors de la tentative de déréférencement.

Cela signifie presque toujours qu’un `&unsafe T` a été conservé au-delà de la durée de vie de sa
cible, ou qu’une référence a été stockée dans une variable statique / globale et a survécu
à l’allocation. Relisez le commentaire `SAFETY` du bloc `&unsafe` ; assurez-vous
que l’invariant revendiqué est effectivement respecté.

### « Débordement de pile (stack overflow) » {#stack-overflow}

Récursion profonde. Au choix :
- Réécrivez sous forme itérative.
- Augmentez la taille de pile : `verum.toml [runtime] stack_size = 4_194_304`.
- Utilisez un trampoline / CPS pour les chaînes d’appels mutuellement récursifs.

### « Tentative de panique pendant une panique » {#attempt-to-panic-during-panic}

Un destructeur (`fn drop`) a paniqué alors que le processus était déjà
en train de dérouler la pile. Rendez `drop` infaillible : absorbez ou journalisez les erreurs à l’intérieur,
ne les propagez pas.

### « Panique d’une tâche de nursery » {#nursery-task-panicked}

```
NurseryError.Panic { task_name, info }
```

Avec `on_error: cancel_all`, les tâches sœurs sont annulées ; la nursery
renvoie l’erreur. Interceptez avec `recover { NurseryError.Panic(_) => ... }`
si la panique est récupérable ; sinon, laissez-la se propager.

## Problèmes de performance {#performance-issues}

### « Ma boucle critique est lente » {#my-hot-loop-is-slow}

Exécutez `verum analyze --escape` :

```
function          total   tier0   tier1   tier2   promoted
tight_loop           48      45       3       0     3/48 (6.3%)
```

Un faible taux de promotion signifie que la plupart des références `&T` effectuent des vérifications à
l’exécution. Options :
1. Refactorisez pour que les références ne s’échappent pas — une itération sur un tableau
   local, par exemple.
2. Demandez explicitement `&checked T` ; le compilateur vous indiquera
   exactement pourquoi il ne peut pas prouver la sûreté.
3. Pour les boucles internes avérées critiques, utilisez `&unsafe T` avec un bloc
   justifié par `SAFETY`.

### « La compilation est lente » {#build-is-slow}

```bash
verum build --timings
```

affiche le temps par phase. Coupables habituels :
- Contrats de la phase 3a ou vérification des raffinements de la phase 4 sur un grand
  fichier contenant de nombreuses fonctions `@verify(formal)` : réduisez le périmètre soumis au SMT,
  ou augmentez `[verify] solver_timeout_ms` uniquement pour les fonctions qui
  en ont besoin via `[verify.modules.*]`.
- Phase 7 (AOT : VBC → LLVM) sur un gros cog : augmentez `codegen_units`
  dans `[profile.release]` (plus de parallélisme, un peu moins d’inlining).

### « Le binaire release est trop volumineux » {#release-binary-too-large}

```toml
[profile.release]
optimize = "aggressive"
lto      = "full"
strip    = true
panic    = "abort"
```

Extrayez le VBC avec `verum build --emit-vbc` et inspectez
`target/release/*.vbc.txt` pour repérer les fonctions surdimensionnées
(une expansion de macros trop large en est une cause fréquente).

## Problèmes de chaîne d’outils {#toolchain-issues}

### « verum: command not found » après installation {#verum-command-not-found-after-install}

L’installateur place le binaire dans `~/.verum/bin`. Ajoutez-le à `PATH` :

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### « verum.toml not found » {#verum-toml-not-found}

Vous exécutez `verum build` en dehors d’un répertoire de projet. Soit
faites un `cd` vers l’un d’eux, soit passez `--manifest-path path/to/verum.toml`.

### « Le LSP ne répond pas » {#lsp-not-responding}

Dans votre éditeur, consultez le journal : la commande `VerumLSPLog` dans VS Code, ou
`:LspLog` dans neovim. Causes habituelles :
- Mauvais binaire `verum` dans le `PATH` ; vérifiez `verum --version`.
- Espace de travail sans `verum.toml` ; le LSP a besoin d’une racine de projet.
- Projet très volumineux à la première ouverture ; l’indexation initiale peut prendre plusieurs dizaines
  de secondes.

### « `@verify(certified)` exige un terme de preuve mais je n’en ai pas fourni » {#verify-certified-needs-a-proof-term-but-i-didn-t-supply-one}

La transcription présentée ici auparavant n’avait pas été revérifiée
indépendamment avant qu’il s’avère que les autres exemples de type `error[V####]` de cette page
avaient une forme fabriquée (voir la note ci-dessus) ; elle a
donc été retirée plutôt que conservée sans vérification. Si `@verify(certified)`
rejette une déclaration sans terme de preuve, commencez par `proof by auto`
puis affinez à partir de là. Consultez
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

```
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Mettez à niveau cog-a pour utiliser serde 2.0 (si disponible), ou épinglez cog-b sur une
version compatible avec serde 1.4 dans `[overrides]`.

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

- `verum explain V####` — explication détaillée d’un code d’erreur.
- [Diagnostics de plantage](/fr/docs/tooling/diagnostics) — rapports,
  fils d’Ariane, gestion des signaux.
- [Glossaire](/fr/docs/reference/glossary) — définition de chaque terme.
- [FAQ](/fr/docs/guides/faq) — questions conceptuelles courantes.
- Discussions GitHub sur le dépôt du projet
- IRC / Matrix : #verum sur libera.chat

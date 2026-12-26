---
sidebar_position: 1
title: Contribuer
description: Comment proposer des changements, ouvrir des issues et soumettre des pull requests.
locale: "fr"
canonicalId: "community/contributing"
canonicalSha256: "3b6f45d07563e925"
slug: "/fr/docs/community/contributing"
---

# Contribuer à Verum {#contributing-to-verum}

Merci de vouloir aider. Le projet Verum progresse grâce à des
contributions de toute taille — corrections de documentation, rapports
de bogues, tests de conformité, implémentations du compilateur et de la
bibliothèque standard, et prototypes de recherche.

## Par où commencer {#where-to-start}

### Vous utilisez Verum et avez trouvé un bogue {#using-verum-and-found-a-bug}

Ouvrez une issue sur le dépôt du projet en incluant :

- La sortie de `verum --version`.
- Un reproducteur minimal (moins de 20 lignes si possible).
- Ce que vous attendiez par rapport à ce qui s'est produit.
- La commande de compilation, le système d'exploitation et l'architecture CPU.

**Si le compilateur lui-même a planté (panic ou
`segmentation fault`),** la chaîne d'outils a déjà enregistré un rapport
structuré sous `~/.verum/crashes/`. Joignez-le avec :

```bash
verum diagnose bundle --scrub-paths     # archive tar.gz sûre à partager
# ou, si la CLI `gh` est configurée :
verum diagnose submit --dry-run         # aperçu, puis retirez --dry-run
```

Le rapport contient la phase active du compilateur, la pile d'appels, la
commande exacte et un environnement filtré (les variables ressemblant à
des secrets sont masquées automatiquement ; `--scrub-paths` remplace en
plus `$HOME` par `~` et le nom d'utilisateur par `<user>`). Consultez
**[Outillage → Diagnostic de plantages](/fr/docs/tooling/diagnostics)**
pour le flux complet.

### Vous souhaitez proposer une fonctionnalité {#want-to-suggest-a-feature}

Petits ajouts : ouvrez une issue décrivant le cas d'usage.

Tout changement touchant la surface du langage, le système de types, le
modèle de vérification ou l'ABI de la bibliothèque standard : **proposez
d'abord une RFC** sous forme d'issue de conception ou de pull request
présentant la motivation, l'impact sur la grammaire, les règles du
système de types et les alternatives.

Les RFC suivent une **période de commentaires de deux semaines** avant
fusion. Les propositions majeures (système de types, modèle de
vérification) peuvent demander davantage de temps.

### Vous souhaitez implémenter quelque chose {#want-to-implement-something}

1. **Consultez le [suivi des issues](https://github.com/verum-lang/verum/issues)** pour repérer les travaux en cours et discuter des priorités avec les mainteneurs.
2. **Revendiquez le sujet dans une issue** avant de démarrer — cela évite les doublons.
3. **Ouvrez tôt une PR brouillon** — ajoutez « WIP » au titre, poussez l'ébauche initiale et recueillez des retours avant de polir.
4. **Tests et documentation** sont obligatoires pour tout changement non trivial.

## Configuration de l'environnement de développement {#development-setup}

Prérequis :

- **Chaîne d'outils Rust** : épinglée dans `rust-toolchain.toml` (édition Rust 2024 ; `rustup` installe automatiquement le canal nightly épinglé dès que vous lancez `cargo`).
- **LLVM 23.1.8** : compilé localement dans `llvm/install/` via `./llvm/build.sh` (`verum_llvm_sys` et `verum_codegen` s'y lient).
- La compilation par défaut construit Z3 5.5.0 à partir de `vendor/z3`. Le moteur facultatif cvc5 nécessite la version 1.5.0.
- **OS hôte** : macOS ou Linux nativement ; Windows est pris en charge via MSVC ou WSL2.

```bash
git clone https://github.com/verum-lang/verum.git
cd verum
git submodule update --init --depth 1 -- vendor/z3
# Optionnel : si vous travaillez sur le moteur cvc5, initialisez également son sous-module :
# git submodule update --init --depth 1 -- crates/cvc5-sys/cvc
./llvm/build.sh                  # compile LLVM 23.1.8 en local sous llvm/install/
cargo build --release -p verum_cli
./target/release/verum --version
```

Pour conserver les sources, les fichiers de compilation et l’installation de LLVM hors du dépôt, définissez `VERUM_LLVM_BUILD_ROOT` avec un chemin absolu avant de compiler. Utilisez un nouveau répertoire si vous changez de version du SDK.

### Travailler sur le compilateur {#working-on-the-compiler}

```bash
cargo build --workspace
cargo test --workspace --lib --bins
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench compilation_regression
```

Les crates clés comprennent `verum_common`, `verum_lexer`,
`verum_fast_parser`, `verum_parser`, `verum_ast`, `verum_types`,
`verum_cbgr`, `verum_smt`, `verum_kernel`, `verum_vbc`, `verum_codegen`,
`verum_verification`, `verum_modules`, `verum_compiler`, `verum_cli`,
`verum_lsp`, `verum_dap` et `verum_workbench`.

Consultez [Architecture → Carte des crates](/fr/docs/architecture/crate-map)
pour la vue complète de l'espace de travail et le rôle de chaque crate.

### Travailler sur la bibliothèque standard et la suite de conformité {#working-on-the-stdlib-and-conformance-suite}

Les sources de la bibliothèque standard résident dans `core/` et leurs
suites de conformité dans `core-tests/` et `vcs/specs/` :

```bash
# Valider les contrats de core/ via la suite de tests du compilateur
cargo test -p verum_compiler --test core_stdlib_validation_test

# Exécuter la Verum Conformance Suite (VCS)
cd vcs
make test-l0 test-l1
```

### Travailler sur le site de documentation {#working-on-the-docs-site}

La documentation publique vit dans le dépôt séparé `website`, construit
avec **Omnitron Lumen** et **Prism** sous Node 24 et `pnpm` :

```bash
cd website
pnpm install --frozen-lockfile
pnpm start           # serveur de développement Lumen avec rechargement à chaud
pnpm check           # portes Lumen de corpus, traduction et conformité
pnpm build           # compilation complète de production vérifiée
```

Consultez le `README.md` du dépôt `website` pour la configuration du
registre et les portes de vérification de publication.

## Standards de code {#code-standards}

### Rust (code du compilateur) {#rust-compiler-code}

- **Formatage** : `cargo fmt --all` avant chaque commit.
- **Avertissements et lints** : `RUSTFLAGS="-D warnings" cargo build --workspace --locked`
  et `cargo clippy --workspace --all-targets` doivent passer sans erreur.
- **Tests** : placez les tests dans `tests/` (pas dans des blocs
  `#[cfg(test)]` inline). Chaque nouvelle `pub fn` doit comporter un
  commentaire rustdoc.
- **Types sémantiques** : utilisez `verum_common::{List, Text, Map, Set, Maybe, Shared}`
  aux frontières orientées Verum plutôt que les collections brutes de la
  bibliothèque standard Rust.
- **Parcours borné** : n'utilisez pas de bibliothèques d'extension de
  pile ni d'augmentation de taille de pile de thread pour contourner la
  récursion profonde ; utilisez des files explicites bornées et des
  opérations structurellement bornées.
- **Intrinsèques VBC** : implémentez les primitives du langage et de la
  bibliothèque standard sous forme d'intrinsèques VBC abaissés
  directement dans l'interpréteur et le backend natif — jamais via des
  couches C/C++ écrites dans le projet.
- **Politique de panic** : les crates bibliothèques **ne doivent pas**
  paniquer sur des entrées utilisateur (propagez `Result`). Les crates
  binaires (`verum_cli`) peuvent signaler les erreurs système
  irrécupérables par un message clair.
- **Unsafe** : chaque bloc `unsafe` doit être accompagné d'un commentaire
  `// SAFETY:` justifiant l'invariant.

### Verum (bibliothèque standard + tests) {#verum-stdlib-tests}

- **Grammaire** : respectez strictement `grammar/verum.ebnf`
  (`type Name is ...`, `implement`, `mount`, `Heap`, `List`, `Text`,
  `f"..."`, `@macro(...)`, sans syntaxe de macros `!` à la Rust).
- **`verum fmt`** avant chaque commit.
- **`verum lint --deny-warnings`** doit passer.
- **Types de raffinement** partout où l'invariant est structurant.
- **Annotations de vérification** : les profils de projet utilisent par défaut `runtime` (`application` et `systems`) ou `formal` / `certified` (`research`), et `[verify].default_strategy` vaut `"formal"` par défaut ; annotez explicitement les fonctions critiques de la bibliothèque standard avec `@verify(formal)` (ou supérieur).

### Messages de commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Types : `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`, `ci`. Exemple :

```
feat(verification): route synthesis obligations for @verify(synthesize)

Dispatch synthesis obligations to the synthesis-capable verification
adapter based on obligation classification instead of falling back to
the default refutation path.
```

### Flux des pull requests {#pull-request-flow}

1. Forkez le dépôt.
2. Créez une branche : `feat/description-courte` ou `fix/description-courte`.
3. Poussez tôt et marquez la PR en brouillon.
4. Traitez les retours de revue dans des commits additionnels afin que
   les relecteurs suivent la progression.
5. Rédigez des messages de commit clairs et autonomes pour l'historique
   durable du dépôt.

**Ne forcez pas** le push sur les branches de PR en cours de revue —
cela détruit le contexte des échanges.

### Liste de contrôle avant revue {#review-checklist}

Avant de demander une revue :

- [ ] `cargo fmt --all -- --check` propre.
- [ ] `RUSTFLAGS="-D warnings" cargo build --workspace --locked` propre.
- [ ] `cargo clippy --workspace --all-targets` propre.
- [ ] `cargo test --workspace --lib --bins` passe.
- [ ] `cd vcs && make test-l0 test-l1` passe pour les changements langage ou stdlib.
- [ ] Les messages de commit respectent le format.
- [ ] Tout nouveau comportement est couvert par des tests.
- [ ] Les changements d'API publique sont documentés (rustdoc et site web).

## Licence {#licensing}

Verum est open source (consultez le fichier `LICENSE` du dépôt et le
manifeste `Cargo.toml` de l'espace de travail pour les conditions
MIT / Apache-2.0). En soumettant une PR, vous certifiez respecter le
Developer Certificate of Origin et acceptez de publier votre
contribution sous la licence du projet.

## Communication {#communication}

- **GitHub** : issues, pull requests et Discussions pour les questions ouvertes.
- **Zulip** : `verum-lang.zulipchat.com` pour les discussions techniques quotidiennes et les permanences.
- **Sécurité** : signalez les vulnérabilités en privé à `security@verum-lang.org` plutôt que dans une issue publique.

## Rétrocompatibilité {#backwards-compatibility}

### Avant 1.0 {#before-1-0}

Verum est en pré-1.0. **Des changements incompatibles peuvent survenir.**
Nous cherchons à les limiter et à les annoncer dans les notes de
version ; semver ne peut pas être considéré comme garanti avant la 1.0.

### Après 1.0 {#after-1-0}

Semver stable. `1.x` ne rompra pas les contrats d'API de `1.x-1` sans
une phase de dépréciation d'au moins une version mineure.

## Processus de décision de l'équipe centrale {#core-team-decision-process}

- **Consensus tacite** pour les changements non litigieux. Laissez la PR
  ouverte 48 heures ; sans objection → fusion.
- **Vote majoritaire** des mainteneurs principaux pour les changements
  de langage ou d'ABI de la bibliothèque standard.
- **Approbation d'une RFC** requise pour toute modification de la
  grammaire, du système de types, du modèle de vérification ou du jeu
  d'opcodes VBC.

## Attentes {#expectations}

- **Répondre aux revues** : sous une semaine lorsque le changement est
  en revue active.
- **Suivre ses issues** : fermez rapidement les issues résolues ; mettez
  le statut à jour si vous passez à autre chose.
- **Accueillir les nouveaux** : chaque ingénieur Verum a commencé par
  une première contribution.

## Reconnaissance {#recognition}

Les contributions sont enregistrées dans l'historique des commits et les
notes de version. Les contributions notables — en particulier un effort
soutenu sur les modules de la bibliothèque standard ou l'infrastructure
de vérification — sont saluées dans les billets de sortie.

## Voir aussi {#related}

- **[Code de conduite](/fr/docs/community/code-of-conduct)** — les
  règles que nous nous imposons mutuellement.
- **[Architecture → Carte des crates](/fr/docs/architecture/crate-map)** —
  le rôle de chaque crate.

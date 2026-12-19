---
sidebar_position: 1
title: Contribuer
description: Comment proposer des modifications, ouvrir des issues et soumettre des pull requests.
locale: "fr"
canonicalId: "community/contributing"
canonicalSha256: "a3e7e883368e78a5"
slug: "/fr/docs/community/contributing"
---

# Contribuer à Verum {#contributing-to-verum}

Merci de vouloir apporter votre aide. Le projet Verum s'est développé
grâce à des contributions de toutes tailles — corrections de documentation,
rapports de bogues, implémentations de fonctionnalités majeures, prototypes
de recherche.

## Par où commencer {#where-to-start}

### Vous utilisez Verum et avez trouvé un bogue {#using-verum-and-found-a-bug}

Ouvrez une issue sur le dépôt du projet avec :
- La sortie de `verum --version`.
- Un exemple minimal reproductible (moins de 20 lignes si possible).
- Ce que vous attendiez par rapport à ce qui s'est produit.
- La commande de compilation, le système d'exploitation et l'architecture CPU.

Des modèles d'étiquettes à la racine du dépôt automatisent le reste.

**Si le compilateur lui-même a planté (panic ou `segmentation fault`),**
la chaîne d'outils a déjà écrit un rapport structuré dans
`~/.verum/crashes/`. Joignez-le avec :

```bash
verum diagnose bundle --scrub-paths     # archive tar.gz sûre à partager
# ou, si l'interface CLI `gh` est configurée :
verum diagnose submit --dry-run         # prévisualisation, puis retirez --dry-run
```

Le rapport contient la phase dans laquelle se trouvait le compilateur, une
trace d'appel (backtrace), la commande exacte et un environnement filtré
(les variables d'environnement semblant contenir des secrets sont
automatiquement masquées ; `--scrub-paths` remplace également `$HOME` par
`~` et le nom d'utilisateur par `<user>`). Consultez
**[Outillage → Diagnostics de plantage](/fr/docs/tooling/diagnostics)**
pour le processus complet.

### Vous souhaitez proposer une fonctionnalité {#want-to-suggest-a-feature}

Petits ajouts : ouvrez une issue décrivant le cas d'usage.

Tout ce qui touche à la surface du langage, au système de types ou à l'ABI
de la bibliothèque standard : **rédigez d'abord une RFC**. Modèle :
`docs/rfcs/TEMPLATE.md` (pas encore présent — rédigez la RFC en format libre
en attendant son ajout).

Les RFC font l'objet d'une **période de commentaires de deux semaines**
avant fusion. Les plus importantes (changements du système de types, modèle
de vérification) peuvent prendre plus de temps.

### Vous souhaitez implémenter quelque chose {#want-to-implement-something}

1. **Consultez le [suivi des issues](https://github.com/verum-lang/verum/issues)** pour voir les travaux en cours et discuter des priorités avec les mainteneurs.
2. **Revendiquez-le dans une issue** avant de commencer — cela évite les travaux en double.
3. **Ouvrez tôt une PR brouillon (draft PR)** — indiquez « WIP » dans le
   titre, poussez le travail initial et obtenez des retours avant de
   peaufiner.
4. **Tests et documentation** obligatoires pour tout changement non trivial.

## Configuration de l'environnement de développement {#development-setup}

```bash
git clone <repository-url>
cd verum
./scripts/bootstrap.sh           # installe Rust 1.82+, LLVM 21 et les solveurs SMT intégrés
cargo build --release -p verum_cli
./target/release/verum --version
```

L'amorçage (bootstrap) prend 20 à 40 minutes lors de la première exécution
(la compilation de LLVM domine).

### Travailler sur le compilateur {#working-on-the-compiler}

```bash
cargo build -p verum_compiler
cargo test -p verum_compiler
cargo bench -p verum_compiler --bench smt_obligations
```

Carte des crates :
- `verum_lexer`, `verum_fast_parser`, `verum_ast`, `verum_types`,
  `verum_cbgr`, `verum_smt`, `verum_vbc`, `verum_codegen`,
  `verum_verification`, `verum_compiler`, `verum_cli`, `verum_lsp`,
  `verum_workbench`.

Consultez [Architecture → Carte des crates](/fr/docs/architecture/crate-map)
pour connaître le rôle de chacune.

### Travailler sur la bibliothèque standard {#working-on-the-stdlib}

```bash
cd core
# fichiers .vr ; modifiez directement sur place
cd ..
cargo test -p verum_compiler --test stdlib
```

### Travailler sur le site de documentation {#working-on-the-docs-site}

La documentation se trouve dans le dépôt website (dépôt distinct). Le site
est un projet Docusaurus :

```bash
cd website
npm ci
npm run start
```

Consultez le README du site web.

## Standards de code {#code-standards}

### Rust (code du compilateur) {#rust-compiler-code}

- **Formatage** : `cargo fmt` avant de commiter. L'intégration continue (CI) l'impose.
- **Lints** : `cargo clippy --all-targets --all-features -- -D warnings`
  doit réussir.
- **Tests** : tests unitaires dans le fichier avec `#[cfg(test)]` ; tests
  d'intégration dans `tests/`. Chaque nouvelle fonction `pub fn` nécessite
  un commentaire rustdoc avec un exemple.
- **Politique de panic** : les crates bibliothèques **ne doivent pas**
  provoquer de panic sur une entrée utilisateur (propagez `Result`). Les
  crates binaires (`verum_cli`) peuvent provoquer un panic sur des erreurs
  système irrécupérables avec un message clair.
- **Unsafe** : accompagné d'un commentaire `// SAFETY:` justifiant
  l'invariant.

### Verum (stdlib + tests) {#verum-stdlib-tests}

- **`verum fmt`** avant de commiter.
- **`verum lint --strict`** doit réussir.
- **Types de raffinement** partout où l'invariant est critique.
- **`@verify(static)`** est la valeur par défaut ; passez à `@verify(formal)`
  pour les fonctions critiques pour la sûreté.

### Messages de commit {#commit-messages}

```
type(scope): <subject>

<body>

<footer>
```

Types : `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`,
`chore`. Exemple :

```
feat(smt): add SyGuS adapter integration

Route synthesis obligations (@verify(synthesize)) to a SyGuS-capable
adapter. The default adapter doesn't support SyGuS; the router now
checks the obligation kind at classification time and dispatches
accordingly.

Closes #1234.
```

### Flux des pull requests {#pull-request-flow}

1. Forkez le dépôt.
2. Créez une branche : `feat/short-description` ou `fix/short-description`.
3. Poussez tôt, marquez comme brouillon (draft).
4. Répondez aux retours de revue par des commits supplémentaires ; laissez
   les relecteurs voir la progression.
5. Une fois approuvée, le mainteneur effectue un squash et fusionne.

Ne faites **pas** de force-push sur les branches de PR pendant la revue —
cela fait perdre le contexte de discussion. Les commits additifs sont
préférés ; le squash a lieu au moment de la fusion.

### Liste de vérification avant revue {#review-checklist}

Avant de demander une revue :

- [ ] `cargo fmt` propre.
- [ ] `cargo clippy -- -D warnings` propre.
- [ ] `cargo test --workspace` réussi.
- [ ] Les messages de commit respectent le format.
- [ ] Les nouveaux comportements disposent de tests.
- [ ] Les modifications de l'API publique sont documentées (rustdoc ou documentation du site web).

## Licence {#licensing}

Verum est sous double licence **Apache-2.0 OR MIT**. Vos contributions
sont acceptées selon les mêmes termes. En soumettant une PR, vous
certifiez être en conformité avec le Developer Certificate of Origin.

## Communication {#communication}

- **GitHub** : issues et PR.
- **Discussions** : pour les questions ouvertes qui ne sont pas des rapports de bogues.
- **Matrix** : `#verum:matrix.org`.
- **Permanence hebdomadaire (office hours)** : le jeudi à 18h00 UTC sur Matrix.
- **Sécurité** : `security@verum-lang.org` — clé PGP dans `SECURITY.md`.

## Rétrocompatibilité {#backwards-compatibility}

### Avant la version 1.0 {#before-1-0}

Verum est en phase pré-1.0. **Des changements incompatibles surviennent.**
Nous essayons de les limiter au maximum et de les annoncer dans les notes
de version ; le versionnage sémantique (semver) ne peut pas être garanti
durant la période pré-1.0.

### Après la version 1.0 {#after-1-0}

Semver stable. `1.x` ne cassera pas les contrats d'API de `1.x-1` sans un
chemin de dépréciation d'au moins une version mineure.

## Processus de décision de l'équipe centrale {#core-team-decision-process}

- **Consensus paresseux (lazy consensus)** pour les modifications non
  controversées. Laissez la PR ouverte pendant 48 heures ; aucune objection
  → fusion.
- **Vote à la majorité** parmi les mainteneurs principaux pour les
  modifications du langage ou de l'ABI de la bibliothèque standard.
- **Approbation par RFC** requise pour tout ce qui modifie la grammaire,
  le système de types, le modèle de vérification ou l'ensemble des opcodes
  VBC (Verum Bytecode).

## Attentes {#expectations}

- **Répondre aux revues** : sous une semaine si la modification est en
  cours de revue active.
- **Assurer le suivi des issues que vous ouvrez** : fermez les issues
  rapidement une fois résolues ; mettez à jour leur statut si vous êtes
  passé à autre chose.
- **Accueillir les nouveaux venus** : chaque ingénieur Verum a un jour été
  un nouveau contributeur.

## Reconnaissance {#recognition}

Les contributions sont consignées dans les notes de version et dans le
fichier AUTHORS. Les contributions notables — en particulier les efforts
soutenus sur des modules de la bibliothèque standard ou sur de nouveaux
backends de vérification — sont mentionnées dans les articles de blog des
versions.

## Voir aussi {#related}

- **[Code de conduite](/fr/docs/community/code-of-conduct)** — les règles
  que nous appliquons les uns envers les autres.
- **[Architecture → Carte des crates](/fr/docs/architecture/crate-map)** —
  le rôle de chaque crate.

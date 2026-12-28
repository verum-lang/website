---
sidebar_position: 9
title: "Export de preuves"
description: "Formats d’export pris en charge, refus des cibles de preuve externes, chemins de sortie, fichiers annexes de provenance et exigences d’admission pour verum export."
locale: "fr"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/fr/docs/verification/proof-export"
---

# Export de preuves {#proof-export}

`verum export` (et son alias `verum export-proofs`) fournit deux cibles
d’export activées — **l’IR typé versionné** (`typed-ir`) et **OWL 2
Functional-Style Syntax** (`owl2-fs`) — tout en **refusant** les cibles de
preuve externes (`lean`, `coq`, `dedukti`, `agda` et `metamath`) de manière
fermée avant de découvrir ou de créer tout fichier de sortie.

:::warning{title="Les cibles de preuve externes sont refusées avant toute E/S fichier"}
L’exportateur du projet ne préserve pas encore l’énoncé source typé exact
jusqu’aux moteurs de rendu des assistants de preuve externes. Afficher
`axiom name : Prop`, `sorry`, `Admitted`, `postulate` ou `$= ? $.`
n’établirait pas l’énoncé source, et une citation source ou un fichier
annexe de provenance ne peut pas réparer une traduction manquante. Demander
`lean`, `coq`, `dedukti`, `agda` ou `metamath` quitte avec le code `106`
(`FeatureNotImplemented`) et laisse intacte toute sortie existante
sélectionnée par l’utilisateur.
:::

## Démarrage rapide {#quick-start}

Vérifiez localement un théorème arithmétique simple avant d’exporter son IR de preuve typé avec `verum export --to typed-ir` (ou l’alias `verum export-proofs`) :

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Synopsis de la commande {#command-synopsis}

`verum export` et `verum export-proofs` passent tous deux par la même
implémentation dans `crates/verum_cli/src/commands/export.rs` :

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Option / Argument | Requis | Comportement |
|---|---|---|
| `--to <FORMAT>` | Oui | Sélectionne le format cible (voir le tableau des cibles ci-dessous). |
| `[FILE]` | Uniquement pour `typed-ir` | Fichier source `.vr` unique à vérifier en types et exporter. Inutilisé par `owl2-fs`, qui parcourt le projet enraciné sur `Verum.toml`. |
| `-o`, `--output <PATH>` | Non | Chemin du fichier de destination. Par défaut `<source>.vtir` pour `typed-ir` et `certificates/owl2-fs/export.ofn` pour `owl2-fs`. Les répertoires parents sont créés automatiquement. |
| `--with-provenance` | Non | Pour `owl2-fs`, écrit un fichier annexe d’attribution à `<output>.provenance.json`. Ignoré par `typed-ir`. N’active pas les cibles de preuve externes refusées et ne porte aucune autorité de preuve. |

## Formats cibles {#target-formats}

| Cible (`--to`) | Alias acceptés | Extension | Statut | Chemin de sortie par défaut | Comportement à la sortie |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Activé | `<source>.vtir` | `0` si l’export vérifié réussit ; non nul si le contrôle de types échoue ou si `<FILE>` est omis |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Activé | `certificates/owl2-fs/export.ofn` | `0` si l’export réussit ; non nul si aucun manifeste n’est trouvé ou si les E/S fichier échouent |
| `lean` | `lean4` | `.lean` | Refusé | Aucun fichier écrit | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Refusé | Aucun fichier écrit | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Refusé | Aucun fichier écrit | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Refusé | Aucun fichier écrit | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Refusé | Aucun fichier écrit | `106` (`FeatureNotImplemented`) |

Tout nom de format non reconnu (par exemple `isabelle`) est rejeté dès
l’analyse des arguments avec un diagnostic d’argument invalide et le code de
sortie `1`.

## Exporter l’IR typé (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` émet une sérialisation JSON canonique, versionnée et autodescriptive
d’un unique module Verum vérifié (`verum_compiler::typed_export`, schéma
`verum-typed-ir` version `2.0.0`) après la vérification de types frontale et
avant l’abaissement vers le bytecode ou le code natif.

```bash
# Sortie par défaut : src/main.vtir
verum export --to typed-ir src/main.vr

# Chemin de sortie explicite
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Contrat et octets canoniques {#contract-and-canonical-bytes}

1. **Vérifié avant export.** Le frontal exécute l’analyse syntaxique complète,
   l’enregistrement et l’inférence de types (`check_only`) avant de construire
   l’artefact. Un fichier comportant la moindre erreur de type est rejeté et
   n’écrit aucun fichier `.vtir`.
2. **Frontière de schéma explicite.** Les types filaires sont convertis
   explicitement plutôt que sérialisés directement depuis les structures AST
   internes.
3. **Déterminisme binaire.** Les tables utilisent des clés triées, les
   déclarations sont triées par nom, les éléments imbriqués préservent l’ordre
   du source et la sortie est du JSON mis en forme avec un saut de ligne final.
   Aucun horodatage, chemin absolu de système de fichiers ni valeur
   d’environnement n’entre dans le fichier.
4. **Expressions structurées avec repli sans perte.** Les contrats (`requires`,
   `ensures`, `decreases`), attributs et corps sont émis de manière
   structurée lorsqu’ils sont couverts, avec repli vers un nœud explicite
   `Opaque { source }` rendu par l’afficheur canonique pour les formes non
   couvertes.
5. **Attributs verbatim.** Les attributs sont préservés avec leurs noms et
   leurs arguments rendus depuis le source afin que des backends externes
   puissent s’appuyer dessus.

Enveloppe représentative de premier niveau :

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Exporter des ontologies OWL 2 (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` parcourt tous les fichiers `.vr` sous le répertoire du manifeste du
projet courant (en ignorant les répertoires cachés, `target/` et
`node_modules/`), construit le graphe canonique `Owl2Graph` partagé avec
`verum audit --owl2-classify` et écrit un document W3C OWL 2 Functional-Style
Syntax `.ofn` trié pour des diffs CI déterministes.

```bash
# Sortie par défaut : certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Chemin de sortie personnalisé avec fichier annexe de provenance (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Voir [Intégration OWL 2](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
pour la correspondance exacte attribut-vers-axiome, les règles d’IRI de base et
le flux aller-retour avec `verum import --from owl2-fs`.

### Fichier annexe de provenance (`--with-provenance`) {#provenance-sidecar-with-provenance}

Lorsque `--with-provenance` est passé avec `--to owl2-fs`, Verum écrit
`<output>.provenance.json` à côté du fichier `.ofn`.
Chaque entrée consigne l’attribution de déclaration découverte lors du parcours
du projet :

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Le fichier annexe couvre les axiomes, les théorèmes, les lemmes et les corollaires déclarés au premier niveau des fichiers sources détectés. Avec `--with-provenance`, une erreur de parcours ou d’analyse syntaxique des fichiers, un marqueur `@framework` mal formé sur l’une de ces déclarations ou une plage ambiguë dans le code source interrompt l’exportation avant que l’un ou l’autre des deux fichiers de sortie ne soit écrit.

| Champ du fichier annexe | Signification |
|---|---|
| `schema_version` | Si une déclaration porte plusieurs marqueurs `@framework`, la version `2` s’applique à tout le fichier. Sinon, la version est `1`. |
| `target_format` | Chaîne cible canonique (`"owl2-fs"`). |
| `declaration_count` | Nombre de déclarations `axiom`, `theorem`, `lemma` et `corollary` collectées. |
| `declarations[].name`, `kind`, `source_file` | Identifiant déclaré, mot-clé de sorte et chemin relatif au manifeste. |
| `declarations[].framework_name`, `framework_citation` | Les deux champs décrivent le marqueur unique. En l’absence de marqueur ou en présence de plusieurs marqueurs, les deux valent `null`. |
| `declarations[].frameworks` | Version `2` uniquement. Chaque déclaration contient les paires `{name, citation}` dans l’ordre du code source, y compris les doublons et les noms inconnus. Sans marqueur, la liste vaut `[]`. |
| `declarations[].discharge_strategy` | Toujours `"statement_only"` — indique une métadonnée d’attribution sans terme de preuve abaissé. |
| `declarations[].obligation_hash`, `proof_term` | Champs réservés (`null`) ; la provenance ne certifie ni ne rejoue les preuves. |

## Refus des cibles de preuve externes {#refusal-of-foreign-proof-targets}

Invoquer `verum export` ou `verum export-proofs` avec `lean`, `coq`, `dedukti`,
`agda` ou `metamath` échoue immédiatement avant d’analyser les fichiers du
projet ou de modifier le système de fichiers :

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Répéter la commande n’écrase jamais un artefact existant et ne le remplace
jamais par un échafaudage admis. Tous les échafaudages historiques stockés
ailleurs restent des entrées de migration non vérifiées plutôt que des
certificats de preuve.

## Artefacts distincts {#distinct-artifacts}

| Artefact | Signification |
|---|---|
| Jugement `verum-native/1` | Énoncé natif exact et certificat rejoué par le vérificateur portable |
| Jugement `verum-native-funext/1` | Rejeu natif sous extensionnalité des fonctions dépendantes explicitement sélectionnée |
| Porteur `verum-source-pi-id/1` | Source réelle plus déclaration sélectionnée, élaborée sous un profil logique explicite |
| Porteur `verum-source-finite/1` | Corps de fonction finie réelle et contrats, élaborés en un jugement natif pour toutes les entrées |
| `.vproof` | Certificat clos minimal accepté par `verum check-proof` selon son propre contrat d’entrée |
| `SmtCertificate` | Enveloppe de solveur non fiable portant des octets de trace opaques et un condensat d’obligation ; refusée par `replay_smt_cert` avec `UnsupportedSmtCertificate` |
| IR typé (`.vtir`) | Représentation canonique de programme vérifié (`verum-typed-ir` v`2.0.0`), pas une preuve de théorème externe |
| Sortie OWL 2 (`.ofn`) | Représentation d’ontologie émise à partir des attributs `@owl2_*`, pas une preuve des contrats sources |
| Fichier annexe de provenance (`.provenance.json`) | Métadonnées d’attribution source et `@framework(...)`, pas un certificat de théorème |

## Moteurs de rendu externes conservés vs voies d’admission activées {#retained-foreign-renderers-vs-enabled-admission-paths}

Les moteurs de rendu externes internes conservés dans la base de code sont des
composants d’implémentation exercés par des contrôles de régression de rendu,
et non des voies d’admission de preuves activées pour les projets. Les
applications prises en charge préservent chaque argument explicite, et les
moteurs de rendu refusent les propositions intermédiaires, les liaisons à
portée limitée ou les instanciations génériques qu’ils ne peuvent pas traduire
fidèlement plutôt que d’omettre ces étapes pour ne prouver que la conclusion
finale.

Les vérifications de formatage seules n’établissent pas l’acceptation par le
vérificateur cible. Un contrôle Lean indépendant ciblé vérifie une véritable
application rendue et rejette la même application avec un argument modifié,
sans revendiquer la correction générale de la traduction.

Pour la vérification source et native des preuves, utilisez le
[profil des systèmes de connaissances](./knowledge-systems.md) ou le
[profil explicite des fonctions sources finies](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Conditions d’activation d’une cible de preuve {#conditions-for-enabling-a-proof-target}

Activer une cible de preuve externe comme exportateur de certificats de projet
requiert l’ensemble des conditions suivantes :

1. **Préservation complète de l’énoncé.** Les lieurs, niveaux d’univers, types
   dépendants, prémisses, définitions et axiomes admis doivent se traduire
   fidèlement sans réduire les énoncés à de simples substituts `Prop`.
2. **Termes de preuve habités.** Un terme de preuve doit habiter son énoncé
   traduit ; l’énoncé d’une proposition n’est pas sa propre preuve.
3. **Rejeu par le vérificateur cible.** Le vérificateur cible doit rejouer le
   terme émis sans hypothèse non déclarée ni trou admis.
4. **Conservation de la provenance et des issues.** Les identités source, les
   identités cible et les issues du vérificateur doivent être consignées aux
   côtés du certificat.

La préservation des preuves est plus faible que la conservativité, la fidélité
ou l’équivalence des fondations. Chaque propriété métathéorique plus forte
nécessite sa propre preuve ; une étiquette de cadre ne peut en établir aucune.

## Implémentation et documentation connexe {#implementation-and-related-documentation}

- Porte d’admission de l’export de projet :
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Sérialiseur d’IR typé :
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Élaborateur de source indépendant :
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [Flux de travail de vérification CLI](./cli-workflow.md) : codes de sortie
  (`101`, `105`, `106`) et contrats de commandes.
- [Profil des systèmes de connaissances](./knowledge-systems.md) : rejeu
  reproductible natif et lié au source.
- [Intégration OWL 2](./owl2.md) : flux d’export et d’import en Functional-Style
  Syntax.

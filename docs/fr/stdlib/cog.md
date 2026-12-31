---
sidebar_position: 9
title: cog
description: "API de bibliothèque Verum pour les manifestes cog (verum.toml), l'inspection d'archives compilées .vbca, les enveloppes de signature Ed25519 et la résolution de dépendances PubGrub."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur core.cog.{manifest,sign,resolve} (analyse de manifestes et allers-retours TOML, signature/vérification Ed25519 et accesseurs de CogSignature, et algèbre PubGrub VersionRange/Term/PartialSolution avec Dependency). Le décodage complet .vbca par read_header et la boucle asynchrone resolve() sur l'interpréteur restent suivis séparément, et ces API de bibliothèque restent distinctes des implémentations Rust de la CLI hôte."
locale: "fr"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/fr/docs/stdlib/cog"
---

# `core.cog` — Sous-système d'outillage cog {#core-cog-cog-tooling-subsystem}

**Couche :** Anneau 4 (`language-services`) · **Montage :** `mount core.cog.*;` ou par sous-module `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` fournit des API de bibliothèque en Verum pur pour analyser et
formater les manifestes cog, inspecter les archives de bytecode `.vbca`
compilées, créer et vérifier des enveloppes de signature Ed25519 sur les
manifestes et les archives sources, et exécuter un résolveur de dépendances de
style PubGrub.

La CLI de paquets de l'hôte utilise des implémentations Rust dans
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
et publie des archives tar sources via le
[flux de travail des paquets](../tooling/cog-packages.md). Ces API de
bibliothèque disposent de schémas et de frontières d'intégration indépendants ;
leur présence n'implique pas qu'une commande CLI ou un service de registre les
invoque directement.

## Choisir une API cog {#choosing-a-cog-api}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Analyser, valider et formater les manifestes `verum.toml` `[cog]` en Verum pur | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Inspecter les en-têtes d'archives `.vbca` compilées, les tables de modules et les graphes de dépendances | `ArchiveHeader`, `ModuleEntry`, lecteurs `.vbca` | `core.cog.archive` |
| Signer ou vérifier des enveloppes Ed25519 sur les empreintes SHA-256 du manifeste et de l'archive source | `CogSignature`, assistants de signature et de vérification | `core.cog.sign` |
| Résoudre les contraintes de version avec l'algèbre d'intervalles PubGrub et les explications de conflits | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Construire, tester et publier des paquets en ligne de commande | CLI hôte `verum` ([flux de travail des paquets](../tooling/cog-packages.md)) | Chaîne d'outils hôte (`verum_cli`) |

## Démarrage rapide {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Organisation des modules {#module-layout}

| Sous-module | Objet |
| --- | --- |
| `core.cog` (`mod.vr`) | Réexportations plates de `manifest`, `archive`, `sign` et `resolve` |
| `core.cog.manifest` | Analyseur, validateur et formateur TOML/`ConfigValue` pour `CogManifest` |
| `core.cog.archive` | Inspection d'en-tête `.vbca`, d'index de modules, de charges utiles et de graphe de dépendances |
| `core.cog.sign` | Enveloppes de signature Ed25519 sur les empreintes SHA-256 du manifeste et de l'archive source |
| `core.cog.resolve` | Solveur de dépendances PubGrub, algèbre d'ensembles d'intervalles de versions et explications de conflits |

## Manifeste {#manifest}

La table d'identité est `[cog]` (et non `[package]`), et les dépendances sont
des tables associant un nom de paquet à `DependencySpec`. Il n'existe pas de
champ de premier niveau `build`, `publish` ou `workspace`.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Fonctions et erreurs de manifeste {#manifest-functions-and-errors}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Analyse un texte TOML via `core.configuration.toml` et délègue à `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Décode une table `ConfigValue` existante en `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formate `CogManifest` en TOML joliment indenté (les commentaires ne sont pas préservés) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Sérialise `CogManifest` en `ConfigValue` (utilise la forme chaîne courte pour les spécifications de registre canoniques) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Vérifie explicitement `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` (`parse_text` ne l'exécute pas automatiquement) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Renvoie `"application"`, `"systems"` ou `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Analyse une étiquette de profil (`parse_value` choisit `LanguageProfile.Application` par défaut pour les étiquettes absentes ou inconnues) |

| Variante `ManifestError` | Déclencheur |
| --- | --- |
| `InvalidToml(Text)` | Erreur de syntaxe ou de sérialisation TOML |
| `MissingField(Text)` | Table ou champ requis absent (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | La valeur possède un type `ConfigValue` incorrect (`ManifestError` implémente `Display` et `Debug`) |
| `InvalidName(Text)` | Nom de cog mal formé |
| `InvalidVersion(Text)` | Échec de `SemVer.parse` sur `cog.version` |
| `InvalidConstraint(Text)` | `SemVerConstraint` invalide sur une dépendance |
| `InvalidLanguageProfile(Text)` | Profil de langage invalide |
| `InvalidDependencySource(Text)` | Source de dépendance mal formée |
| `InvalidLicense(Text)` | Expression de licence SPDX invalide |

Notes sur la sémantique d'analyse :

- `default_features` est extrait depuis la clé `"default"` à l'intérieur de `[features]`.
- Dans les spécifications de dépendances sous forme de table, la priorité de
  source est `path` > `git` (`branch` > `tag` > `rev` > `Default`) >
  `workspace = true` > `registry`.
- La bibliothèque lit `[dev-dependencies]` et `[build-dependencies]` (avec trait
  d'union), alors que le
  [manifeste de la CLI hôte](../reference/verum-toml.md#dependencies-devdependencies-builddependencies)
  utilise des tirets bas et refuse les champs `registry`/`workspace` par
  dépendance. Considérez-les comme des schémas distincts lors de l'interfaçage
  d'outils.

Source : [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Format d'archive (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Une archive VBCA v1.0 se compose d'un en-tête petit-boutiste de 32 octets, des
charges utiles de modules stockées et d'un index de modules en queue. Chaque
entrée d'index stocke une longueur de nom UTF-8 sur 32 bits et les octets du
nom, trois champs non signés sur 64 bits (décalage de la charge utile, taille
stockée, empreinte de contenu — les 8 premiers octets du condensat BLAKE3
interprétés comme un `UInt64` petit-boutiste), ainsi qu'un compteur de dépendances
sur 32 bits suivi d'indices de modules sur 32 bits. Les rédacteurs v1.0 plus
anciens laissaient `index_size` à `0`, auquel cas l'index s'étend jusqu'à EOF.

### Constantes et drapeaux {#constants-and-flags}

| Constante | Valeur | Signification |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Version majeure de format prise en charge |
| `ARCHIVE_VERSION_MINOR` | `0` | Version mineure de format prise en charge |
| `ARCHIVE_HEADER_SIZE` | `32` | Taille fixe d'en-tête en octets |
| `FLAG_IS_STDLIB` | `0x01` | Archive de la bibliothèque standard |
| `FLAG_COMPRESSED` | `0x02` | Les charges utiles portent un cadrage de compression |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Métadonnées de débogage incluses |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Table de correspondance source incluse |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Noms des champs d'enregistrement dépouillés |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Noms des variantes de somme dépouillés |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Contraintes dépouillées |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Détails de protocoles dépouillés |

### Types et variantes d'erreur {#types-and-error-variants}

| Type | Champs / Méthodes |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (SHA-256 hexadécimal minuscule de 64 caractères de l'archive entière) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, méthode `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Fonctions d'archive {#archive-functions}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Validation peu coûteuse de l'en-tête uniquement (nombre magique, version, plafond de nombre de modules) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Valide l'index complet (UTF-8, noms dupliqués, bornes des dépendances, bornes des charges utiles), copie les charges utiles stockées, calcule le SHA-256 de l'archive |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Lit le fichier de manière asynchrone via `core.io.file.read_async` et décode ; les erreurs d'E/S remontent dans `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Recherche linéaire par nom de module pleinement qualifié |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Emprunte les octets stockés de la charge utile (y compris le préfixe de compression si `FLAG_COMPRESSED` est positionné) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Additionne `data_size` sur toutes les entrées de modules |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Résout les dépendances par indices en noms de modules |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Tri topologique dépendances d'abord ; renvoie `Result.Err` nommant tout cycle |
| Utilitaires de drapeaux | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Contrôles par masque de bits sur `ArchiveHeader.flags` |

Source : [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) et [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Signature Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` lie un manifeste et une archive source ensemble au moyen d'une
unique signature Ed25519 sur la concaténation de 64 octets
`SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. Les appelants
fournissent la représentation JSON canonique ; `sign_cog` ne canonise pas le
JSON. L'horodatage `signed_at` est une métadonnée stockée dans l'enveloppe et
ne fait pas partie du message signé.

### Types {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // privé ; clé publique Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // privé ; signature Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // privé ; SHA-256 du JSON canonique du manifeste
    source_sha256:   Text { self.len() == 64 },   // privé ; SHA-256 de l'archive source
    signed_at:       Rfc3339Time,                 // privé
};
```

`CogSignature` implémente également `Clone` et expose les accesseurs en lecture seule `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` et `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` implémente `Display` et `Debug`.

| Variante `CogSignatureError` | Signification |
| --- | --- |
| `InvalidPublicKey(Text)` | Clé hexadécimale de mauvaise longueur ou hexadécimal invalide |
| `InvalidSignature(Text)` | Signature hexadécimale de mauvaise longueur ou hexadécimal invalide |
| `InvalidManifestHash(Text)` | Empreinte de manifeste mal formée |
| `InvalidSourceHash(Text)` | Empreinte d'archive source mal formée |
| `HashMismatch { public expected, public computed }` | L'empreinte recalculée ou fournie ne correspond pas à l'enveloppe |
| `SignatureFailed(Ed25519Error)` | Erreur de signature Ed25519 sous-jacente |
| `VerificationFailed` | La vérification cryptographique Ed25519 a échoué |
| `EncodingError(Text)` | Erreur d'encodage de l'enveloppe |

### Fonctions {#functions}

| Fonction | Signature | Comportement |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Calcule les deux condensats SHA-256, signe leur concaténation de 64 octets et horodate avec `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Recalcule indépendamment les deux condensats, vérifie `HashMismatch`, décode la clé et la signature hexadécimales et exécute une vérification Ed25519 stricte |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Vérifie l'enveloppe par rapport aux condensats de 32 octets fournis par l'appelant sans rehacher les octets d'entrée |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Renvoie la charge utile exacte de 64 octets de condensats concaténés signée par `sign_cog` |

Les appelants doivent vérifier indépendamment la confiance accordée à l'éditeur
en comparant `sig.public_key()` à une clé d'éditeur épinglée ou de confiance en
complément de la vérification cryptographique. Ces enveloppes de bibliothèque
sont distinctes du
[protocole de publication de sources](../tooling/cog-packages.md#source-archive).

Source : [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Résolution de dépendances (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` implémente un solveur de contraintes PubGrub asynchrone :
algèbre canonique d'ensembles d'intervalles de versions, termes positifs/négatifs,
dérivation d'incompatibilités guidée par les conflits avec retour arrière
(*backjumping*), et explications structurées de conflits.

### Types principaux et protocole {#core-types-and-protocol}

| Type | Forme / Variantes | Rôle |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Identifiant opaque de paquet (nu ou `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Borne d'intervalle |
| `Interval` | `{ lo: Bound, hi: Bound }` | Unique intervalle de versions contigu |
| `VersionRange` | `{ public intervals: List<Interval> }` | Liste canonique triée d'intervalles disjoints et non adjacents |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(champs privés)* | Contrainte positive (doit être dans `range`) ou négative (doit être hors de `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(champs de variantes privés)* | Nœud d'arbre de dérivation pour des explications de conflits lisibles |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(champs privés)* | Clause de conflit (conjonction de termes ne pouvant pas tenir simultanément) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(champs de variantes privés)* | Entrée dans la pile de solution partielle |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(champs privés)* | Journal courant des décisions du solveur et des dérivations par propagation unitaire |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, constructeur `Dependency.new(package, constraint)`) | Unique arête de dépendance renvoyée par un fournisseur |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Réponse du fournisseur pour `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Échec du fournisseur remonté dans `ResolveError.Provider` |
| `DependencyProvider` | Protocole : `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, défaut `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), défaut `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (plus haute autorisée) | Frontière entre la logique pure du solveur et les index/caches de paquets |
| `Lockfile` | Accesseurs `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Table résolue des dépendances transitives paquet-vers-version (à l'exclusion de la racine) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Graphe de dépendances insatisfaisable ou échec du fournisseur |

### Algèbre et fonctions du solveur {#algebra-and-solver-functions}

| Groupe | Fonctions |
| --- | --- |
| Constructeurs d'intervalles | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Prédicats et ops sur intervalles | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Termes | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Incompatibilités | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Solutions partielles | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Solveur de premier niveau | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` accepte le catalogue du
fournisseur par valeur (les listes non triées et les doublons sont normalisés)
et produit un intervalle singleton par précédence distincte acceptée par
`matches_default`, en préservant les règles de pré-version par branche.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` ne porte qu'un nom de paquet et un `VersionRange` : l'unification
des fonctionnalités (*features*) et le filtrage des `dev-dependencies` doivent
être appliqués par l'appelant avant de générer les arêtes, et `Lockfile` ne
télécharge ni ne vérifie les octets d'archive.

Source : [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (réexportations chapeau des sous-modules vérifiés) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) et [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — constantes de format binaire, drapeaux et `IoFailure`/`io_error_kind` couverts ; le décodage complet `.vbca` par `read_header` sous l'interpréteur est suivi séparément |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` et `Dependency` couverts ; la boucle asynchrone `resolve()` sous l'interpréteur est suivie séparément |

## Limites d'intégration {#integration-boundaries}

Utilisez la [référence du manifeste hôte](../reference/verum-toml.md) et les
[commandes de paquets](../tooling/cog-packages.md) lors de l'utilisation de la
CLI `verum`. Utilisez `core.cog` pour construire des outils, registres ou
validateurs natifs en Verum. La réussite de contrôles unitaires sur un
analyseur, un lecteur d'archive, un assistant de signature ou un résolveur
individuel n'établit pas un flux complet de publication, d'installation et de
compilation de bout en bout.

## Voir aussi {#see-also}

- [Référence du manifeste cog (`verum.toml`)](../reference/verum-toml.md) — schéma de manifeste de la CLI hôte.
- [Paquets cog](../tooling/cog-packages.md) — flux de publication et d'installation de la CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` et adaptateur TOML utilisés par `core.cog.manifest`.
- [`core.security`](./security.md) — primitives Ed25519 utilisées par `core.cog.sign`.
- [`core.hash`](./hash.md) — hachage SHA-256 utilisé par `core.cog.archive` et `core.cog.sign`.

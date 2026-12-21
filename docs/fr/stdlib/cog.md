---
sidebar_position: 9
title: cog
description: "API de bibliothèque Verum pour les manifestes, l’inspection d’archives compilées, les signatures et la résolution de dépendances."
status: regression-only
locale: "fr"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/fr/docs/stdlib/cog"
---

# `core.cog` — Sous-système d’outillage cog {#core-cog-cog-tooling-subsystem}

`core.cog` fournit des API de bibliothèque Verum pour analyser des manifestes, inspecter des
archives `.vbca` compilées, signer les octets d’un manifeste et de ses sources, et résoudre des dépendances.

La CLI de paquets de l’hôte utilise des implémentations Rust dans
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Elle publie des archives tar source via le
[flux de travail des paquets](/fr/docs/tooling/cog-packages). Ces API de bibliothèque ont des
schémas et des limites d’intégration distincts ; leur présence n’établit pas qu’une commande
CLI ou un service de registre les utilise.

## Organisation {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | réexports |
| `manifest.vr` | analyseur et formateur `CogManifest` |
| `archive.vr` | inspection de l’en-tête `.vbca`, de l’index des modules et de la charge utile |
| `sign.vr` | signatures Ed25519 sur les empreintes du manifeste et des sources |
| `resolve.vr` | résolution de dépendances à la manière de Pubgrub |

## Manifeste {#manifest}

La table d’identité est `[cog]`, et non `[package]`, et les dépendances forment une
TABLE associant un nom à une spécification plutôt qu’une liste portant son propre nom. Il n’y a
ni champ `build`, ni `publish`, ni `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // la table `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // `[meta]` libre
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // expression SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // par ex. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Le nom est la CLÉ DE LA TABLE, la spécification ne le répète donc pas, et la
// contrainte de version est facultative car une source path/git/workspace
// porte sa version implicitement.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` analyse du TOML en `Result<CogManifest, ManifestError>` ;
`parse_value(&value)` accepte une `ConfigValue` existante.
`format_text(&manifest)` renvoie `Result<Text, ManifestError>`, et
`format_value(&manifest)` produit une `ConfigValue`. Les champs obligatoires
manquants renvoient `ManifestError.MissingField`. `default_features` est rempli
à partir de la clé `"default"` dans `[features]`, les valeurs omises ou non
reconnues de `[language].profile` prennent par défaut
`LanguageProfile.Application`, et `is_valid_cog_name(&name)` vérifie
explicitement la syntaxe de `CogName` (`parse_text` ne l’exécute pas sur les
noms analysés).

La bibliothèque lit `[dev-dependencies]` et `[build-dependencies]`, tandis que le
[manifeste de la CLI hôte](/fr/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
utilise des tirets bas. La bibliothèque représente également des sources par dépendance de registre et
d’espace de travail que l’analyseur de dépendances de la CLI refuse. Traitez-les comme des
schémas distincts lors de la création d’outils ; la conversion entre eux exige une validation
explicite de chaque champ.

Source : [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Format d’archive (`.vbca`) {#archive-format-vbca}

L’en-tête de 32 octets, en petit-boutiste, contient le nombre magique `VBCA`, les versions majeure et mineure,
les drapeaux, le nombre de modules, le décalage de l’index et la taille de l’index. La version 1.0 stocke
les charges utiles des modules entre l’en-tête et l’index. Les anciens écrivains 1.0 laissaient
la taille de l’index à zéro. Les lecteurs peuvent déterminer son étendue à partir de la longueur du fichier.

Chaque entrée d’index contient un nom UTF-8 préfixé par sa longueur en octets sur 32 bits,
trois champs non signés de 64 bits (décalage de charge utile, taille stockée et empreinte de contenu),
et un nombre de dépendances sur 32 bits suivi d’indices de modules sur 32 bits.
L’écrivain calcule l’empreinte du module à partir des huit premiers octets du condensat BLAKE3
du module d’origine, interprétés comme un `UInt64` petit-boutiste.

| Drapeau d’en-tête | Valeur |
| --- | --- |
| Bibliothèque standard | 0x01 |
| Charges utiles compressées | 0x02 |
| Informations de débogage | 0x04 |
| Table de correspondance source | 0x08 |
| Noms de champs supprimés | 0x10 |
| Noms de variantes supprimés | 0x20 |
| Contraintes supprimées | 0x40 |
| Détails de protocoles supprimés | 0x80 |

`read_header(&bytes)` renvoie `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` valide l’index, y compris les noms UTF-8, les noms
dupliqués, les indices de dépendances et les bornes des charges utiles, et
renvoie `Result<CogArchive, ArchiveError>`. Le `CogArchive` résultant expose
`header()` et `sha256()`, le SHA-256 hexadécimal en minuscules de toute l’entrée.
`find_module` renvoie `Maybe<&ModuleEntry>`, et `module_bytes` renvoie
`Maybe<&List<Byte>>` empruntant ses octets stockés, y compris le préfixe de
compression dans une archive compressée. `total_payload_size` additionne les
tailles stockées. Les fonctions d’inspection des drapeaux d’en-tête `is_stdlib`,
`is_compressed`, `has_debug_info`, `has_source_map` et `is_stripped` examinent
`ArchiveHeader.flags`.

`dependency_graph` associe les noms de modules aux noms de leurs dépendances.
`topological_order` renvoie `Result<List<Text>, Text>` dans l’ordre
dépendances-d’abord et signale les cycles. La fonction asynchrone
`read_archive(&path)` lit via `core.io.file.read_async`. Les erreurs de fichier
portent leur `StreamError` d’origine dans `ArchiveError.IoFailure`, afin que les
appelants puissent inspecter son `kind()`.

[Lecteur Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
et [écrivain d’archive](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Signature Ed25519 {#ed25519-signing}

Le module de signature accepte séparément les octets JSON canoniques du manifeste et les octets
de l’archive source :

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` porte `public_key`, `signature`, `manifest_sha256`,
`source_sha256` et `signed_at`. Le message signé est la concaténation des
deux condensats SHA-256 bruts, avec le condensat du manifeste en premier. L’appelant fournit la
représentation JSON canonique ; la fonction de signature ne canonise pas le JSON.
L’horodatage est consigné dans l’enveloppe et ne fait pas partie du message signé.

`verify_cog` recalcule les deux condensats, les compare avec l’enveloppe et vérifie
la signature à l’aide de sa clé publique. L’appelant doit établir séparément que
cette clé appartient à un éditeur autorisé.
`verify_cog_precomputed_hashes` accepte deux condensats `&[Byte; 32]` existants
et évite de hacher les octets d’entrée ; l’appelant assume la provenance de ces
condensats. `signing_message` calcule et renvoie la charge utile de 64 octets
constituée des deux condensats concaténés que signe `sign_cog`.

Ces signatures de bibliothèque ne sont pas acceptées par le
[protocole de publication de sources](/fr/docs/tooling/cog-packages#source-archive).

Source : [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Résolution de dépendances {#dependency-resolution}

La résolution est asynchrone et obtient les informations sur les paquets auprès d’un
`DependencyProvider` :

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Le fournisseur implémente `list_versions` et `get_dependencies`. Il peut également
contrôler la priorité des paquets et le choix des versions. Le solveur utilise des plages de versions,
la propagation de contraintes et des explications de conflits pour sélectionner des versions concrètes.
Il ne télécharge ni n’authentifie les octets d’archive.

`range_from_constraint(&requirement, available)` prend le catalogue du fournisseur par valeur. Il renvoie un intervalle singleton pour chaque préséance de version distincte acceptée par `matches_default`. Le catalogue peut être non trié et contenir des doublons. Pour une exigence telle que `1.2.*`, un catalogue ne contenant que `1.2.1` et `1.2.3` produit ces deux points. Une publication ultérieure de `1.2.2` devient sélectionnable lorsque l’appelant évalue l’exigence sur le catalogue mis à jour. L’admission des préversions suit chaque alternative de l’exigence analysée.

Son enregistrement `Dependency` ne contient qu’un paquet et une plage de versions. L’activation
des fonctionnalités et la politique relative aux dépendances de développement doivent être gérées avant de produire
ces arêtes ; elles ne sont pas représentées dans le `Lockfile` renvoyé. Cette valeur de bibliothèque
diffère également du schéma de fichier verrou sur disque de la CLI hôte.

Source : [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Statut {#status}

| Fichier | Statut |
|---|---|
| `mod.vr` | **non documenté** — réexports — pas encore de suite de conformité |
| `manifest.vr` | **régression uniquement** — analyse et formatage de manifeste — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **non vérifié** — lecture d’archives — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **non vérifié** — signature + vérification Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **non vérifié** — résolution pilotée par fournisseur ; la politique des fonctionnalités et des arêtes de développement relève de l’appelant — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Limites d’intégration {#integration-boundaries}

Utilisez la [référence du manifeste hôte](/fr/docs/reference/verum-toml) et les
[commandes de paquets](/fr/docs/tooling/cog-packages) lorsque vous travaillez avec la CLI.
Utilisez les types et déclarations source de cette bibliothèque lorsque vous implémentez des outils Verum.
Le fait qu’un analyseur, un lecteur d’archives, un résolveur ou un utilitaire de signature réussisse ses propres vérifications
n’établit pas un flux complet de publication, d’installation et de compilation.

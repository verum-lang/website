---
sidebar_position: 21
title: "Registre local de manifestes cog"
description: "Documentation Verum : registre local de manifestes cog."
locale: "fr"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/fr/docs/tooling/cog-registry"
---

# Registre local de manifestes cog {#local-cog-manifest-registry}

`verum cog-registry` stocke et recherche des manifestes JSON de contenu mathématique vérifié
dans des répertoires locaux. Chaque manifeste décrit un cog, ses dépendances déclarées,
une enveloppe de reproductibilité, des attestations et des étiquettes de découverte.

Pour publier des paquets sources vers un registre réseau et gérer les dépendances d’un
projet, utilisez les [commandes de paquets cog](/fr/docs/tooling/cog-packages).
Le catalogue local de manifestes possède son propre format JSON et son propre stockage. Il ne
téléverse pas d’archives sources, n’installe pas de dépendances et ne vérifie pas de fermeture de dépendances.

## Démarrage rapide {#quick-start}

Comparez des versions de cogs publiées selon l’ordre de `core.base.semver.SemVer` afin de
vérifier la compatibilité lors des mises à niveau mineures :

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Ce que vérifient les commandes {#what-the-commands-verify}

`publish` et `verify` vérifient que le hachage en chaîne enregistré dans l’enveloppe peut être
recalculé à partir de ses trois chaînes de hachage composantes. Ils ne recalculent pas ces
hachages composants à partir des fichiers sources, des environnements de construction ni des artefacts compilés.
Une enveloppe cohérente établit donc une relation interne entre des valeurs stockées,
sans établir la reproductibilité ni l’exactitude mathématique.

Les attestations sont stockées comme des métadonnées fournies. La CLI peut signaler ou filtrer par
type d’attestation, mais elle n’authentifie pas les signataires, ne vérifie pas les signatures Ed25519,
n’exécute pas de vérification de preuves et ne rejoue pas de certificats. Un manifeste sans aucune attestation peut
passer à la fois `publish` et `verify`.

## Commandes et stockage {#commands-and-storage}

Toutes les sous-commandes acceptent `--output plain|json|markdown` ; la valeur par défaut est `plain`.
Voici la syntaxe des commandes, avec les arguments optionnels entre crochets :

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` sélectionne un répertoire du système de fichiers. Sans lui, la CLI parcourt le répertoire
courant et ses ancêtres à la recherche de `Verum.toml`, en acceptant l’ancien `verum.toml`, et
utilise `<project>/target/.verum_cache/cog-registry`. En dehors d’un projet, fournissez une
racine explicite. L’ouverture d’une racine crée le répertoire s’il n’existe pas,
y compris pour les commandes `lookup` et de miroir.

`--registry-id` vaut `local` par défaut. Il étiquette le registre local ; il ne
sélectionne aucun service réseau, n’authentifie aucun éditeur et ne modifie pas le chemin de stockage.
Les manifestes sont stockés sous `<root>/<sanitized-name>/<version>.json`, où les
caractères autres que les caractères alphanumériques ASCII, `.`, `-` et `_` sont remplacés par `_`.

`--version` attend `major.minor.patch` avec un suffixe optionnel non vide `-prerelease`.
Les trois composantes numériques doivent tenir dans des entiers non signés de 32 bits. Ces
commandes prennent une version exacte, et non un intervalle de version de dépendance.

### `publish` {#publish}

Lit un fichier JSON `CogManifest` et le stocke sous la racine sélectionnée :

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

La commande rejette une enveloppe incohérente. Si un manifeste existant est trouvé
au même chemin de stockage, un hachage en chaîne différent produit `VersionConflict` et
un code de sortie non nul. Le même hachage en chaîne est accepté sans effet : il laisse le
manifeste stocké inchangé, y compris sa description, ses étiquettes et ses attestations.

Cette comparaison porte sur le hachage d’enveloppe enregistré. Elle ne compare pas d’archives
sources et ne hache pas l’ensemble du manifeste, et les fichiers JSON restent des fichiers ordinaires
modifiables sur disque. `publish` ne résout pas et ne valide pas les dépendances déclarées.

### `lookup` {#lookup}

Lit le manifeste pour un nom et une version exacts :

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Une entrée manquante, un fichier illisible ou un JSON invalide produit un code de sortie non nul.
Une sortie JSON réussie est un résultat de recherche avec `"kind": "Found"` et un champ imbriqué
`"manifest"`, plutôt qu’un manifeste nu utilisable directement avec `publish --manifest`.
`lookup` n’exige pas d’enveloppe valide et ne vérifie pas que le nom et la
version stockés correspondent au chemin demandé.

### `search` {#search}

Combine n’importe lesquels des filtres optionnels. Chaque filtre fourni doit correspondre :

| Option | Correspondance |
|---|---|
| `--name` | Sous-chaîne sensible à la casse du nom du manifeste |
| `--paper-doi` | Entrée exacte dans `tags.paper_doi` |
| `--framework` | Entrée exacte dans `tags.framework_lineage` |
| `--theorem` | Entrée exacte dans `tags.theorem_catalogue` |
| `--require-attestation` | Présence du type d’attestation spécifié |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Sans filtres, `search` liste les manifestes qu’elle parvient à lire. Les entrées illisibles ou mal formées
sont ignorées. La recherche est une opération de découverte : une correspondance n’établit pas
la validité de l’enveloppe ni la véracité d’une attestation.

### `verify` {#verify}

Recalcule le hachage en chaîne et signale quels types d’attestation sont présents :

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

La commande échoue si `lookup` échoue ou si l’enveloppe est incohérente. L’absence
d’attestations ne la fait pas échouer. Les valeurs JSON `attestations` sont des booléens
de présence, et non des résultats de vérification de signature ou de contrôle de preuve.

### `consensus` {#consensus}

Compare les hachages en chaîne enregistrés entre plusieurs racines de répertoires locaux. Fournissez au moins un
`--mirror` ; chacun est un chemin du système de fichiers, et non une URL :

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

La CLI utilise la politique par défaut de la bibliothèque, qui ne compare que les manifestes renvoyés
comme `Found`. Son résultat présente les limites suivantes :

| Résultats de recherche sur les miroirs | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Les manifestes trouvés portent tous le même hachage en chaîne | `true` | Ce hachage |
| Les manifestes trouvés portent des hachages en chaîne différents | `false` | `null` |
| Aucun manifeste n’est trouvé | `true` | `null` |

`NotFound` et les erreurs de recherche par miroir ne rompent pas l’accord entre les manifestes
trouvés. Une racine qui ne peut pas être ouverte fait échouer la commande avant la comparaison.
La commande renvoie un code de sortie non nul lorsque `consensus` vaut `false`, mais même une recherche
où tout est manquant peut se terminer avec succès. Inspectez `per_mirror` et exigez les résultats
`Found` attendus avant de traiter la sortie comme une preuve de disponibilité.

La comparaison ne vérifie ni la validité de l’enveloppe, ni l’identité nom/version stockée,
ni les signatures, ni un nombre minimal de miroirs réussis. Des hachages concordants seuls
n’établissent pas que chaque miroir possède le paquet ou que son contenu est digne de confiance.
Il n’existe aucun drapeau CLI pour un quorum ou des clés d’éditeurs de confiance.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Crée un exemple en mémoire et affiche son résultat de recherche. Rien n’est écrit dans une
racine de registre local. L’exemple utilise un contenu synthétique et des données d’attestation
factices ; il s’agit d’une démonstration de métadonnées. Comme pour `lookup`, le JSON encapsule le manifeste
dans un résultat `Found`.

## Enveloppe de reproductibilité {#reproducibility-envelope}

Le producteur fournit les octets représentés par `input_hash`, `build_env_hash`
et `output_hash`. Ces champs sont destinés à décrire respectivement les entrées, l’environnement
de construction et les sorties. L’auxiliaire `CogReproEnvelope::compute` de la bibliothèque
hache chaque séquence d’octets fournie avec BLAKE3 et encode le résultat en
hexadécimal minuscule. Il ne découvre pas de fichiers et n’assemble pas d’enregistrement de chaîne d’outils.

Le hachage en chaîne est calculé sur les chaînes de composantes UTF-8 avec des séparateurs
saut de ligne et sans saut de ligne final :

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

La vérification d’enveloppe de la CLI applique cette formule aux chaînes du manifeste.
Elle ne valide pas séparément leur format hexadécimal et ne recalcule pas leurs
octets sous-jacents. Les autres champs du manifeste, y compris les dépendances et les attestations,
ne sont pas directement inclus dans cette formule.

## JSON du manifeste {#manifest-json}

Voici la structure du manifeste, avec des valeurs fictives de hachage et de signature à titre illustratif.
Remplacez-les par les valeurs produites pour votre contenu avant d’utiliser le fichier avec
`publish`.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Les horodatages sont des secondes Unix fournies dans le manifeste. Les contraintes de dépendances sont
des chaînes stockées ; aucune commande de cette famille ne les résout, ne parcourt les dépendances
ni ne vérifie de fermeture de dépendances.

### Types d’attestation {#attestation-kinds}

Les noms de types acceptés décrivent les preuves déclarées par l’éditeur :

| Type | Catégorie de preuve déclarée |
|---|---|
| `verified_ci` | Vérification en CI |
| `honesty` | Audit d’honnêteté de preuve |
| `coord` | Cohérence des annotations de vérification/cadre |
| `cross_format` | Vérifications inter-formats ou contrôles d’exportation |
| `framework_soundness` | Audit de solidité du cadre |

Le type, l’étiquette du signataire, la signature et l’horodatage sont des valeurs stockées. Publier
un tel enregistrement n’exécute pas l’audit nommé. Le filtre de recherche `--require-attestation`
vérifie uniquement le type.

Pour les appelants qui intègrent la bibliothèque Rust, `sign_attestation` et
`verify_attestation` fournissent des opérations Ed25519 avec des clés fournies explicitement.
`MultiMirrorClient::lookup_with_consensus_policy` accepte également des exigences explicites de quorum,
d’identité et de clés d’attestation. Il s’agit d’API de bibliothèque distinctes ;
les commandes CLI ci-dessus n’activent pas ces contrôles.

## Outils associés et implémentation {#related-tools-and-implementation}

- [Paquets Cog](/fr/docs/tooling/cog-packages) décrit les commandes de paquets sources et
  les dépendances de projet.
- [Inspection de certificats SMT](/fr/docs/tooling/cert-replay) documente des outils
  distincts d’inspection de certificats ; le catalogue local de manifestes ne les invoque pas.
- Les [gestionnaires CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  définissent la validation des commandes, les sorties et les codes de sortie.
- La [bibliothèque du registre](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  définit `CogManifest`, le calcul d’enveloppe, le stockage local et les politiques de miroir.

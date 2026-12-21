---
sidebar_position: 5
title: archive
description: "Créer des archives tar, inspecter des vues d’entrées empruntées et valider des flux d’archives complets et bornés."
status: regression-only
locale: "fr"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/fr/docs/stdlib/archive"
---

# `core.archive` — Empaquetage d’archives de fichiers {#core-archive-file-archive-packaging}

Une archive regroupe des entrées nommées dans un unique flux d’octets. La compression est distincte :
`core.archive.tar` lit et écrit des octets tar ; `core.compress.mod_gzip.Gzip`
décode les octets gzip avant qu’ils n’atteignent le lecteur tar.

Utilisez `read_archive_strict` pour une validation complète des entrées. Il vérifie le cadrage et
les limites de ressources avant de renvoyer les entrées. L’appelant doit tout de même valider les chemins,
les types d’entrées et les métadonnées applicatives avant d’utiliser une archive non fiable.

## Créer et inspecter une archive tar {#create-and-inspect-a-tar-archive}

Ce programme complet écrit une entrée de fichier binaire et la relit avec des
limites explicites. Exécutez-le avec `verum run --tier interpret` dans un projet.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

Cet exemple exerce l’exécution dans l’interpréteur. Il n’établit pas la prise en charge AOT
native pour chaque opération d’archive.

## Vues d’entrées empruntées {#borrowed-entry-views}

`TarEntry` stocke ses champs de manière privée. Les accesseurs empruntent les valeurs stockées ;
la lecture d’un chemin, d’un type ou d’une charge utile ne nécessite pas de copier toute l’entrée.

| Méthode | Type de retour | Signification |
|---|---|---|
| `path()` | `&Text` | Chemin dans l’archive, avec des séparateurs `/`. |
| `entry_type()` | `&EntryType` | Fichier régulier, répertoire, lien ou un autre type tar. |
| `content()` | `&List<Byte>` | Charge utile binaire exacte. |
| `mode()` | `Int` | Bits de mode POSIX. |
| `mtime()` | `Int` | Date de modification en secondes Unix. |

Maintenez une vue empruntée dans la durée de vie de son entrée. Faites une copie explicite
lorsque la valeur doit survivre à ce propriétaire. Inspectez `EntryType.Symlink(target)` et
`EntryType.Hardlink(target)` pour lire une cible de lien ; un lien n’est pas un fichier régulier.

## Constructeurs et écriture {#constructors-and-writing}

Les fonctions suivantes résident dans `core.archive.tar` et renvoient `TarEntry` :

| Constructeur | Arguments |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int` ; le mode vaut `0o777` par défaut. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` renvoie `Result<List<Byte>, TarError>` contenant
des octets tar non compressés. Elle n’écrit pas de fichiers, ne compresse pas le résultat et n’accorde
pas la permission d’extraire les entrées. Pour envelopper les octets tar dans gzip,
passez-les avec un niveau de compression et un tampon de sortie à
[`Gzip.encode`](/fr/docs/stdlib/compress).

## Lecture stricte de flux complet {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` renvoie
`Result<List<TarEntry>, TarReadError>`. Son profil pris en charge inclut :

- Les en-têtes USTAR et GNU exacts, y compris les nombres octaux positifs ou nuls vérifiés et les nombres binaires GNU.
- Les fichiers réguliers, répertoires, liens symboliques et liens physiques.
- Les extensions GNU de chemin long et de lien long.
- Un en-tête PAX local par entrée, avec les champs `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` et `mtime` entier. Le champ `size` PAX contrôle la charge utile
  physique et le remplissage de l’entrée suivante.

Les chemins et les métadonnées textuelles doivent être en UTF-8. Le lecteur rejette les NUL intégrés dans
les valeurs d’extension, les extensions dupliquées ou concurrentes, les extensions orphelines, PAX
global, les fichiers épars, les périphériques, les FIFO, les clés PAX inconnues et les drapeaux de type non pris en charge.
Les métadonnées numériques négatives ou fractionnaires sont rejetées. Les nombres binaires GNU
ambigus dont le bit de signe est positionné sont rejetés.

Chaque charge utile nécessite un remplissage complet par des zéros. L’archive doit se terminer par deux blocs
de zéros ; toute donnée restante doit consister uniquement en des blocs complets de zéros bornés.
Aucune liste partielle d’entrées n’est renvoyée lorsqu’une entrée ultérieure ou un octet final échoue.

### Limites de ressources {#resource-limits}

Chaque champ de `TarReadLimits` est public et obligatoire. Toutes les limites sont
positives ou nulles ; zéro interdit cette ressource. Une archive vide valide nécessite tout de même au
moins 1024 octets en entrée pour ses deux blocs de terminaison.

| Champ | Budget |
|---|---|
| `max_input_bytes` | Entrée tar totale non compressée. |
| `max_entries` | Entrées renvoyées, hors en-têtes d’extension. |
| `max_entry_bytes` | Octets de charge utile d’une entrée renvoyée. |
| `max_total_content_bytes` | Octets de charge utile cumulés des entrées renvoyées. |
| `max_extensions` | Nombre d’en-têtes d’extension. |
| `max_extension_bytes` | Octets de charge utile d’extension cumulés. |
| `max_text_bytes` | Longueur d’un champ textuel décodé. |
| `max_trailing_padding_bytes` | Remplissage de zéros après les blocs de fin requis. |

Les dépassements de limite renvoient `TarReadError.LimitExceeded(TarReadLimit)` identifiant le
budget. Les autres erreurs distinguent les en-têtes, remplissages, terminateurs, données finales
et enregistrements d’extension malformés. `TarReadError.Format(TarError)` conserve
l’erreur d’en-tête ou numérique sous-jacente ; `TarReadError.InvalidLimits` rejette
un budget négatif.

### Admission applicative {#application-admission}

La validation stricte du format ne rend pas les chemins d’archive sûrs pour l’extraction.
Les applications doivent indépendamment rejeter les chemins absolus, les traversées, les noms
dupliqués et les chemins fichier/répertoire en conflit, et décider si les liens sont
autorisés. Les entrées compressées nécessitent une limite d’expansion distincte avant analyse.
La publication de cogs exige également la concordance des sommes de contrôle et du manifeste ; voir
[archives source](/fr/docs/tooling/cog-packages#source-archive).

### Lecteur permissif {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` conserve son
comportement permissif historique. Ce n’est pas un validateur d’admission : il n’exige pas
un cadrage strict de l’entrée complète et n’implémente pas le profil GNU
strict. `TarFormat.unpack` utilise ce lecteur ; utilisez `read_archive_strict` directement
lorsque le contrat strict est requis.

## Protocole d’archive universel {#universal-archive-protocol}

`core.archive.Archive` définit `algorithm()`, `pack(&List<ArchiveEntry>)` et
`unpack(&[Byte])`. L’empaquetage renvoie des octets d’archive ; le dépaquetage renvoie des entrées ;
les deux opérations renvoient `Result<…, ArchiveError>`.

`ArchiveEntry` stocke de manière privée un chemin, un mode POSIX, une date de modification, un type et une
charge utile binaire. `ArchiveEntryKind` représente les fichiers réguliers, répertoires,
liens symboliques et liens physiques. Les fonctions du module parent `entry_for_file`,
`entry_for_directory` et `entry_for_symlink` construisent des entrées universelles.
Leurs équivalents dans `core.archive.tar` construisent des entrées spécifiques au format ; le
parent réexporte également ces constructeurs avec un préfixe `tar_`.

### Adaptateurs TarEntry ↔ ArchiveEntry {#tarentry-archiveentry-adapters}

| Fonction | Résultat |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Les conversions utilisent les vues empruntées et constructeurs publics. Elles préservent le chemin,
le mode, la date de modification, le contenu binaire et les cibles de liens prises en charge. Les types tar non pris
en charge renvoient `ArchiveError.InvalidEntry` ; ils ne sont jamais requalifiés en
fichiers réguliers. `TarFormat.unpack` propage cet échec sans renvoyer de
liste partielle d’entrées universelles.

Le modèle universel ne comporte pas de champs UID, GID ou nom de propriétaire. Ces champs sont perdus
lors de la conversion ; la conversion inverse utilise les valeurs de propriétaire par défaut des constructeurs tar.
Utilisez `TarEntry` directement lorsque les métadonnées de propriété spécifiques au format importent.

### Répartition par algorithme {#algorithm-dispatch}

`tar_format() -> TarFormat` construit l’adaptateur tar concret. La fonction déclarée
`adapter_for(ArchiveAlgorithm)` renvoie `Result<Heap<dyn Archive>, ArchiveError>` ;
sa coercition générique de tas vers protocole n’est pas établie par les exemples
d’adaptateur concret et peut échouer à la vérification stricte des sources. Utilisez l’adaptateur concret lorsque
cette fabrique est rejetée.

| Algorithme | Étiquette | Extensions | Adaptateur |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Non implémenté. |
| `Ar` | `ar` | `a`, `ar` | Non implémenté. |
| `Cpio` | `cpio` | `cpio` | Non implémenté. |

`archive_algorithm_tag` et `archive_algorithm_extensions` prennent
`&ArchiveAlgorithm` ; elles identifient un format sélectionné sans inspecter d’octets.
Les adaptateurs indisponibles renvoient `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`.
Les erreurs de format utilisent `ArchiveError.Format(Text)` ; les entrées non prises en charge
utilisent `ArchiveError.InvalidEntry(Text)`.

## Références d’implémentation {#implementation-references}

- [Source Tar et API publique](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Adaptateurs d’archives universels](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Contrôles d’archives exécutables](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)

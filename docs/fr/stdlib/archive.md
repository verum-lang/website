---
sidebar_position: 5
title: archive
description: "Créer et valider des archives tar USTAR/GNU/PAX (core.archive.tar), inspecter les vues ArchiveEntry et TarEntry, appliquer une lecture stricte bornée et composer avec core.compress."
status: partial
status_detail: "L'écriture tar USTAR/GNU/PAX, la lecture stricte bornée, les allers-retours universels Archive/TarFormat et la composition de pipeline gzip sont couverts sous l'interpréteur dans core-tests/archive/{tar,mod} ; la parité AOT native et les formats zip/ar/cpio restent suivis."
locale: "fr"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/fr/docs/stdlib/archive"
---

# `core.archive` — Empaquetage d’archives de fichiers {#core-archive-file-archive-packaging}

`core.archive` fournit l’empaquetage d’archives multi-fichiers dans l’**Anneau 4 (`language-services`)**. Il sépare l’empaquetage (`List<Entry> -> List<Byte>`) de la compression de flux d’octets ([`core.compress`](/fr/docs/stdlib/compress)) : `core.archive.tar` lit et écrit des flux tar non compressés, et les appelants encapsulent ou désencapsulent explicitement les couches gzip ou zstd.

Utilisez `core.archive.tar.read_archive_strict` avec des `TarReadLimits` explicites dès que vous lisez des archives non fiables. Il valide le cadrage complet, les bornes numériques, les extensions et le remplissage par zéros avant de renvoyer toute entrée.

## Organisation des modules {#module-layout}

| Module | Exports |
| --- | --- |
| `core.archive` | `public module tar`, protocole `Archive`, `ArchiveEntry` (et accesseurs), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, constructeurs universels (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), réexportations non préfixées `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` et réexportations de fonctions préfixées `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` et constructeurs d'entrées) depuis `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (et accesseurs), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Choisir une API d’archive {#choosing-an-archive-api}

| Besoin | API | Notes de sûreté / frontière |
| --- | --- | --- |
| Lire des archives tar non fiables ou fournies de l’extérieur | `read_archive_strict(bytes, &limits)` | Applique des `TarReadLimits` explicites (octets en entrée, entrées, contenu, extensions PAX, remplissage final) avant de renvoyer toute entrée |
| Lire des tampons tar internes de confiance | `read_archive(bytes)` | Décodeur de commodité sans réglage personnalisé des budgets de ressources |
| Écrire des archives tar portables (chemins longs inclus) | `write_archive(&entries)` | Émet des en-têtes USTAR avec deux blocs terminaux à zéro ; préfixe automatiquement des en-têtes PAX lorsque les chemins dépassent 155 + 100 octets |
| Produire ou déballer des paquets `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/fr/docs/stdlib/compress) (`Gzip` / `Zstd`) | Bornez toujours d’abord la sortie décompressée (`Gzip.decode_single` / `Zstd.decode`), puis transmettez les octets décompressés à `read_archive_strict` |
| Écrire des pipelines d’archivage indépendants du format | Protocole `Archive` + `TarFormat` / `adapter_for` | Utilise les abstractions universelles `ArchiveEntry`, `ArchiveEntryKind` et `ArchiveAlgorithm` |

## Démarrage rapide : créer et vérifier strictement une archive tar {#quick-start}

Ce programme complet construit une archive tar contenant une entrée binaire et la valide avec des `TarReadLimits` explicites (exécutez avec `verum run --tier interpret`) :

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## Composer `core.archive` avec `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` garde intentionnellement la compression orthogonale. Pour produire et déballer en toute sécurité un paquet `.tar.gz`, encodez les octets tar avec `core.compress.mod_gzip.Gzip.encode` à l’écriture, et décodez avec un `Gzip.decode_single` borné avant de passer les octets décompressés à `read_archive_strict` à la lecture :

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

Remplacez `Gzip.encode` / `Gzip.decode_single` par `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` pour produire et vérifier des paquets `.tar.zst` avec la même discipline de bornage en deux étapes.

## `core.archive.tar` — Entrées tar, types et écriture {#core-archive-tar-tar-entries-types-and-writing}

### Champs et vues empruntées `TarEntry` {#tarentry-borrowed-views}

Les dix champs de `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) sont `public`, et `TarEntry` fournit également des méthodes de vue empruntée afin que les appelants inspectent les chemins, les types et les charges utiles binaires par référence sans copie :

| Méthode | Type de retour | Signification |
| --- | --- | --- |
| `path()` | `&Text` | Chemin dans l’archive utilisant des séparateurs `/` (non validé ; les appelants doivent normaliser/filtrer avant extraction sur disque). |
| `entry_type()` | `&EntryType` | Fichier ordinaire, répertoire, lien symbolique/matériel (portant la cible `&Text`) ou type tar spécial. |
| `content()` | `&List<Byte>` | Charge utile binaire exacte (non vide uniquement pour les fichiers ordinaires). |
| `mode()` | `Int` | Bits de mode POSIX (par exemple `0o644` ou `0o755`). |
| `mtime()` | `Int` | Horodatage de modification en secondes Unix. |

### `EntryType` et constructeurs {#entrytype-and-constructors}

`EntryType` comporte neuf variantes (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), associées aux octets ASCII canoniques d’indicateur de type USTAR (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) via `entry_type_byte(&EntryType) -> Byte`.

| Constructeur (`core.archive.tar`) | Signature | Remarques |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Fichier ordinaire ; fixe `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Entrée de répertoire avec contenu vide. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Lien symbolique utilisant le mode conventionnel `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Lien symbolique préservant un mode POSIX explicite. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Lien matériel stockant `target` sans accès au système de fichiers. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` émet des en-têtes USTAR avec deux blocs terminaux de 512 octets à zéro. Les chemins qui ne peuvent pas être découpés sur une frontière `/` en un préfixe de 155 octets et un nom de 100 octets reçoivent automatiquement un en-tête étendu PAX local précédent portant `path`.

`TarError` (9 variantes, implémentant `Display`, `Debug`, `Clone`, `PartialEq` et `Eq`) : `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Lecture stricte de flux complet {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` valide un tampon tar non compressé entier selon un profil explicite et un budget de ressources avant de renvoyer toute entrée.

**Profil accepté :**

- En-têtes exacts USTAR (`"ustar\000"`) et GNU (`"ustar  \0"`) de 512 octets avec sommes de contrôle vérifiées et champs numériques octaux non négatifs ou binaires GNU.
- Fichiers ordinaires (`'0'` / NUL), répertoires (`'5'`), liens matériels (`'1'`) et liens symboliques (`'2'`).
- Extensions GNU de chemin long (`'L'`) et de lien long (`'K'`) (doivent se terminer par un unique NUL et ne contenir aucun NUL imbriqué).
- Au plus un en-tête PAX local (`'x'`) par entrée, restreint à `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` et `mtime` entier. Le `size` PAX régit la charge utile et le remplissage de l’entrée, jamais le corps d’un en-tête d’extension lui-même.

**Entrées rejetées :**

- PAX global (`'g'`), fichiers creux (*sparse*), périphériques caractère/bloc, FIFO, indicateurs de type inconnus et clés PAX inconnues.
- Texte non UTF-8, NUL imbriqué dans les extensions, surcharges GNU/PAX en double ou concurrentes, extensions orphelines, entrées non-fichiers avec charge utile non nulle, nombres négatifs ou fractionnaires et champs binaires GNU avec le bit de signe positionné.
- Remplissage de charge utile non nul, blocs terminateurs à zéro manquants ou isolés et données de queue non nulles ou non alignées sur un bloc.

### `TarReadLimits`, `TarReadLimit` et `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Chaque champ de `TarReadLimits` est public et doit être positif ou nul (`0` interdit cette ressource ; même une archive vide valide requiert `max_input_bytes >= 1024` pour les deux blocs terminateurs à zéro). `TarReadLimits` implémente `Default` (64 Mio d’entrée / de contenu total, 10 000 entrées / extensions, 16 Mio par entrée, 1 Mio d’octets d’extension, 4 Kio de texte, 10 Kio de remplissage final), `Clone`, `PartialEq`, `Eq` et `Debug` :

| Champ de `TarReadLimits` | Variante `TarReadLimit` correspondante | Budget contrôlé |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Longueur totale du tampon d’entrée non compressé. |
| `max_entries` | `EntryCount` | Entrées renvoyées (hors en-têtes d’extension). |
| `max_entry_bytes` | `EntryBytes` | Taille de charge utile de toute entrée renvoyée. |
| `max_total_content_bytes` | `TotalContentBytes` | Octets de charge utile cumulés sur l’ensemble des entrées renvoyées. |
| `max_extensions` | `ExtensionCount` | Nombre d’en-têtes d’extension PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Octets de charge utile cumulés sur l’ensemble des en-têtes d’extension. |
| `max_text_bytes` | `TextBytes` | Longueur en octets de tout chemin décodé, cible de lien ou chaîne de propriétaire. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Blocs entiers à zéro autorisés après les deux blocs finaux requis. |

`TarReadLimit` implémente `Clone`, `PartialEq` et `Eq`. `TarReadError` (11 variantes, implémentant `Display`, `Debug`, `Clone`, `PartialEq` et `Eq`) : `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Admission applicative et lecteur permissif {#application-admission-and-the-permissive-reader}

:::caution{title="La validation stricte du format n’est pas la sûreté de l’extraction"}
`read_archive_strict` valide uniquement le cadrage sur le fil et les plafonds de ressources. Avant d’extraire une archive non fiable sur disque, les applications doivent rejeter indépendamment les chemins absolus, les composants de traversée `..`, les chemins de fichiers/répertoires en double ou en collision et les liens symboliques ou matériels indésirables, ainsi que borner l’expansion compressée avant l’analyse tar. Voir [les archives sources](/fr/docs/tooling/cog-packages#source-archive) pour les vérifications de publication Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` conserve l’ancien comportement permissif de cadrage (tolérant les blocs finaux manquants et les en-têtes PAX globaux sans plafonds de ressources). `TarFormat.unpack` délègue à `read_archive` ; appelez directement `read_archive_strict` chaque fois qu’une validation d’admission stricte est requise.

## Protocole universel `Archive` et `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` définit une couche indépendante du format au-dessus d’`ArchiveEntry` et du protocole `Archive` :

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Accesseurs et constructeurs d’`ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` stocke ses champs de manière privée et expose cinq accesseurs en lecture seule :

| Méthode | Type de retour | Signification |
| --- | --- | --- |
| `path()` | `&Text` | Chemin de l’entrée à l’intérieur de l’archive. |
| `mode()` | `Int` | Bits de mode POSIX (par exemple `0o644`). |
| `mtime()` | `Int` | Horodatage de modification en secondes Unix (`0` si non défini). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` ou `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Octets de charge utile du fichier (non vides pour les fichiers ordinaires). |

Construisez des entrées universelles avec `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (la racine réexporte également les constructeurs spécifiques à tar sous les noms `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` et `tar_write_archive`).

### Exemple complet d’`Archive` universelle {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### Conversion `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Fonction | Signature | Remarques |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Préserve chemin, mode, mtime, contenu et cibles de liens prises en charge. Rejette les types périphérique, FIFO et PAX avec `ArchiveError.InvalidEntry`. Abandonne `uid`, `gid`, `uname` et `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Reconstruit une `TarEntry` avec les métadonnées de propriétaire par défaut (`uid/gid = Some(0)`, `uname`/`gname` vides). |

### Répartition des algorithmes {#algorithm-dispatch}

`tar_format() -> TarFormat` construit l’adaptateur tar concret implémentant `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` renvoie `ArchiveError.UnsupportedAlgorithm` pour les formats non implémentés ; notez que la coercition dynamique `Heap<dyn Archive>` peut échouer à la vérification stricte des sources, privilégiez donc `tar_format()` directement.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Adaptateur concret |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Non implémenté (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Non implémenté (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Non implémenté (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` et `ArchiveError` implémentent tous `Clone`, `PartialEq` et `Eq` ; `TarFormat` implémente `Default`, `Clone` et `Debug`. `ArchiveError` implémente également `Display` et `Debug` : `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Statut {#status}

| Fichier | Statut | Remarques |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — protocole universel `Archive`, `TarFormat`, `ArchiveEntry`, conversions, `TarReadLimits.default()` et composition `.tar.gz` couverts sous l'interpréteur. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — écrivain USTAR/GNU/PAX, lecteur strict borné, vues d'entrées et taxonomie des erreurs couverts sous l'interpréteur. |

## Voir aussi {#see-also}

- [`core.compress`](/fr/docs/stdlib/compress) — codecs gzip, Brotli, Zstd et LZ4 composés autour des flux d’archives.
- [`core.encoding`](/fr/docs/stdlib/encoding) — formats de sérialisation de données structurées.
- [`core.io`](/fr/docs/stdlib/io) — primitives d’E/S sur flux d’octets.
- [Archives sources Cog](/fr/docs/tooling/cog-packages#source-archive) — disposition des archives de paquets et vérifications de manifestes.

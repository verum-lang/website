---
title: "Entrées/sorties de fichiers"
description: "Lire, écrire, diffuser en flux et projeter en mémoire des fichiers — en mode synchrone et asynchrone."
locale: "fr"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/fr/docs/cookbook/file-io"
---

# Entrées/sorties de fichiers {#file-i-o}

Chaque recette ci-dessous utilise `core.io.fs` et suppose que la fonction
dispose de `using [FileSystem, IO]` dans sa portée. Consultez
[`stdlib/io`](/fr/docs/stdlib/io) pour l'API complète.

## Lire un fichier ligne par ligne {#read-a-file-line-by-line}

```verum
mount core.io.fs;
mount core.io.{BufReader};

fn count_errors(path: &Path) -> IoResult<Int>
    using [FileSystem]
{
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

> **Limitation connue — cette boucle plante en AOT.** L'interpréteur affiche chaque ligne ; le binaire AOT lit
> correctement le fichier puis provoque une erreur dans `BufReader.read_until` dès
> la première itération, en déréférençant la VALEUR de l'élément là où il attend
> une référence. La lecture orientée ligne est réservée à l'interpréteur tant que ce
> défaut n'est pas résolu. `read_to_string` ci-dessous n'est pas affecté aux deux niveaux, tout comme
> `Text.lines()` sur une chaîne déjà lue — le défaut vient de l'itération sur
> `BufReader`, pas du découpage en lignes.

`BufReader.new(file)` enveloppe par défaut le fichier dans un tampon de 8 Kio ;
pour les traitements séquentiels où vous savez que le fichier est volumineux, préallouez :

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## Lire tout le fichier en une fois {#read-the-whole-file-at-once}

Lorsque le fichier tient confortablement en mémoire (disons moins de 10 Mio) et que vous
en avez besoin dans sa totalité, préférez les API en une seule opération :

```verum
// Octets :
let bytes: List<Byte> = fs.read(path)?;

// Texte (valide l'UTF-8 — renvoie une erreur s'il est invalide) :
let text: Text = fs.read_to_string(path)?;

// Lignes — matérialisées immédiatement :
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

Pour les fichiers plus grands que la mémoire disponible, n'utilisez **jamais** `read_to_string` —
passez par un flux basé sur `BufReader` comme ci-dessus.

## Écrire un fichier {#write-a-file}

```verum
fn write_summary(path: &Path, summary: &Summary) -> IoResult<()>
    using [FileSystem]
{
    let mut w = BufWriter.new(File.create(path)?);
    for record in &summary.records {
        w.write_all(record.to_text().as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // ne l'oubliez pas !
    Result.Ok(())
}
```

### Écritures atomiques {#atomic-writes}

Un plantage entre `File.create` et `flush` laisse un fichier incomplet. Pour les
données critiques, écrivez dans un fichier voisin puis **renommez-le** à la place du fichier cible —
POSIX garantit que le renommage est atomique au sein d'un même système de fichiers :

```verum
fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()>
    using [FileSystem]
{
    let tmp = path.with_extension("tmp");
    {
        let mut w = BufWriter.new(File.create(&tmp)?);
        w.write_all(contents)?;
        w.flush()?;                                     // tampon -> File
        w.get_ref().sync_data()?;                       // File -> disque
    }
    fs.rename(&tmp, path)?;                            // atomique
    Result.Ok(())
}
```

`sync_data` force le système d'exploitation à envoyer les données vers le stockage persistant ; sans
cela, les données peuvent ne résider que dans le cache de pages pendant un certain temps après le retour de
`flush`.

## Ajouter à la fin d'un fichier {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## Piège — oublier de vider le tampon (`flush`) {#pitfall-forgetting-to-flush}

La destruction (`Drop`) de `BufWriter` vide *bien* le tampon, mais **ignore silencieusement l'erreur**. Pour les
écritures critiques, appelez `.flush()?` explicitement afin qu'un échec soit propagé :

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propage les erreurs
}  // destruction ici : nouvelle tentative silencieuse de vidage, toute erreur est perdue
```

## Copier, renommer, supprimer {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // renvoie le nombre d'octets copiés
fs.rename(old_path, new_path)?;                       // atomique au sein du système de fichiers
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // échoue s'il n'est pas vide
fs.remove_dir_all(path)?;                             // récursif
```

## Lister un répertoire {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` renvoie un itérateur en flux ; il ne matérialise pas une
liste. Pour des listages complets, enveloppez dans `.collect<List<_>>()`.

### Parcours récursif {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## Métadonnées de fichier {#file-metadata}

:::note{title="`md.len()` n'exige plus `Metadata` dans la portée"}

C'est corrigé, et la note reste présente car le contournement qu'elle décrit
figurait sur cette page et certains lecteurs peuvent encore l'appliquer.

Avec uniquement `mount core.io.fs;` — l'import par lequel cette page commence —
`md.len()` n'atteignait pas `Metadata.len`. Le type du récepteur n'était pas
résoluble au point d'appel, de sorte que l'appel compilait vers l'opcode natif de
longueur de conteneur : il répondait **1**, le nombre de champs de
`Metadata` (`{ raw: FsMetadataRaw }`), sans aucune erreur.

Vérifié sur un compilateur recompilé, avec les deux écritures, sur le
même fichier :

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

et en réécrivant le fichier de test à trois octets, les deux répondent `size=3`,
donc le nombre suit bien le fichier plutôt que la forme de l'enregistrement.

La non-régression est verrouillée par
`vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr`,
qui vérifie les deux écritures sur un fichier de dix octets. Dix a été choisi
délibérément : un fichier de test d'un octet rendrait la bonne réponse identique à
l'ancienne réponse erronée, et la spécification passerait dans les deux cas.

Vous pouvez toujours préférer nommer le type dans le `mount` — cela documente ce que
le fichier utilise — mais rien n'en dépend plus.

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` renvoient les secondes sous forme
// d'`Int` — il n'existe pas de `modified()`. `permissions()` renvoie un
// `Permissions`, pas un nombre, donc demandez-lui son `mode()` avant de
// le formater en octal.
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## Liens symboliques {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // créer

let metadata = fs.symlink_metadata(path)?;           // ne suit pas le lien
let target   = fs.read_link(path)?;                  // → Path
```

## Permissions {#permissions}

```verum
// `Permissions` se construit À PARTIR d'un mode, sans être muté vers un autre : sa surface
// comprend `from_mode`, `mode`, `readonly`, `set_readonly`. Il n'existe ni
// `set_mode` dessus, ni fonction utilitaire `fs.set_mode`.
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// Lire le mode actuel, activer un bit, puis le réécrire :
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## Fichiers projetés en mémoire {#memory-mapped-files}

:::caution{title="Non disponible"}
Il n'existe pas de module `core.io.mmap`. `core/io/` contient `buffer`, `engine`, `file`,
`fs`, `mod`, `path`, `process`, `protocols` et `stdio` — le module que
cette section vous indiquait auparavant d'importer n'a jamais existé, pas plus que
`Mmap` et `MmapMut`. Le seul code de projection présent dans l'arborescence est
`MmapPolicy` du VFS SQLite, qui choisit une taille mais ne projette rien en mémoire.

En attendant qu'une API de projection arrive, lisez les gros fichiers avec `BufReader` et une
boucle par blocs. Cela coûte les appels `read` que la projection aurait évités,
et cela fonctionne aujourd'hui :

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // `&mut chunk[..]`, pas `&mut chunk` — c'est la tranche que `read`
        // attend, et le tableau nu se convertit en une tranche vide.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## Entrées/sorties asynchrones {#async-i-o}

Pour les serveurs à haut débit, utilisez les variantes `_async` :

La surface asynchrone est un TYPE DISTINCT — `AsyncFile` — et non des méthodes
`_async` greffées sur `File` :

```verum
mount core.io.file.{AsyncFile};
mount core.io.buffer.{BufReader};

async fn count_errors_async(path: &Text) -> IoResult<Int>
    using [FileSystem]
{
    let file = AsyncFile.open(path).await?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

`AsyncFile.open` / `.create` / `.open_with_options` planifient l'appel système
sur le pool d'entrées/sorties ; les méthodes d'instance `.read`, `.write`, `.read_to_end`,
`.read_to_string`, `.write_all`, `.flush`, `.sync_all` et `.seek` sont
toutes `async` et cèdent la main lorsque les données ne sont pas prêtes. Pour traiter tout un fichier en un seul
appel, il existe quatre fonctions libres qui évitent entièrement de manipuler un descripteur :

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

Il n'existe pas de `File.open_async` — le
`File` synchrone possède `open` / `create` / `create_new` / `options` et
rien d'asynchrone — et l'ouverture asynchrone prend un `&Text`, pas un `&Path`.

## Gestion des erreurs {#error-handling}

Variantes courantes de `IoError` pour les entrées/sorties sur fichiers :

| Variante                | Cause                                                  |
|-------------------------|--------------------------------------------------------|
| `NotFound`              | Le chemin n'existe pas.                                |
| `PermissionDenied`      | Bit de lecture/écriture/exécution manquant.            |
| `AlreadyExists`         | `File.create` avec `create_new(true)` sur un chemin existant.|
| `InvalidData`           | Échec de la vérification UTF-8 dans `read_to_string`.  |
| `IsADirectory`          | `File.open` sur un répertoire.                         |
| `NotADirectory`         | Appel système de répertoire sur un fichier.            |
| `StorageFull`           | Plus d'espace disponible sur le périphérique.          |
| `QuotaExceeded`         | Quota utilisateur dépassé.                             |
| `InvalidFilename`       | Séquence d'octets illégale dans le chemin.             |
| `Interrupted`           | Un signal a interrompu l'appel système.                |

`IoError` implémente `Display`, donc `f"{e}"` fournit un message lisible.
Consultez [language/error-handling](/fr/docs/language/error-handling) pour l'échelle
complète de gestion des erreurs.

## Tester avec un système de fichiers virtuel {#testing-with-a-virtual-filesystem}

Le simulateur `MemoryFs` remplace le vrai contexte `FileSystem` dans les tests :

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## Voir aussi {#see-also}

- **[`stdlib/io`](/fr/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  descripteurs de fichiers asynchrones, mmap.
- **[`stdlib/text`](/fr/docs/stdlib/text)** — `Text.from_utf8`, itération sur les
  lignes, utilitaires d'encodage.
- **[`stdlib/sys`](/fr/docs/stdlib/sys)** — chemins, environnement, descripteurs
  de fichiers.
- **[Tutoriel outil en ligne de commande](/fr/docs/tutorials/cli-tool)** — un projet qui
  combine les entrées/sorties sur fichiers avec la configuration et les rapports.

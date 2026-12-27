---
title: "Entrées/sorties de fichiers"
description: "Lire, écrire, diffuser en flux, inspecter les métadonnées et parcourir des fichiers — en mode synchrone et asynchrone."
locale: "fr"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/fr/docs/cookbook/file-io"
---

# Entrées/sorties de fichiers {#file-i-o}

Verum répartit les opérations sur fichiers entre deux modules complémentaires
sous `core.io` :

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` et les fonctions de
  commodité telles que `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async`)
  accepte des chemins sous forme de `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`, `copy`,
  `rename`, `remove_file`, `remove_dir`, `remove_dir_all`, `read_dir`,
  `walk_dir`, `metadata`, `symlink`, `symlink_metadata`, `read_link`,
  `set_permissions`) accepte des chemins sous forme de `&Path`.

Consultez [`stdlib/io`](/fr/docs/stdlib/io) pour la référence complète de l'API.

## Démarrage rapide {#quick-start}

Écrivez du texte UTF-8 avec `core.io.file.write`, relisez-le avec `read_to_string`,
vérifiez le contenu et supprimez le fichier temporaire via `core.io.fs.remove_file` :

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## Lire un fichier ligne par ligne {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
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

:::caution{title="Limitation connue — BufReader.lines() en AOT"}
L'interpréteur lit chaque ligne, tandis qu'un binaire AOT provoque une faute
dans `BufReader.read_until` dès la première itération lors du parcours de
`reader.lines()`. L'itération orientée ligne via `BufReader.lines()` est
actuellement réservée à l'interpréteur. `fs.read_to_string` suivi de
`Text.lines()` fonctionne aux deux niveaux, et `reader.next_line()` évite le
chemin d'itération sur tranches de `BufRead.read_until`.
:::

`BufReader.new(file)` enveloppe le lecteur dans un tampon de 8 Kio par défaut ;
pour les traitements séquentiels volumineux, allouez un tampon plus grand :

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Lire tout le fichier en une fois {#read-the-whole-file-at-once}

Lorsqu'un fichier tient confortablement en mémoire, utilisez les fonctions
auxiliaires en une seule opération de `core.io.fs` (prenant `&Path`) ou de
`core.io.file` (prenant `&Text`) :

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Octets :
    let _bytes: List<Byte> = fs.read(path)?;

    // Texte (valide l'UTF-8 — renvoie InvalidData s'il est invalide) :
    let text: Text = fs.read_to_string(path)?;

    // Lignes — matérialisées immédiatement :
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Pour les fichiers plus grands que la mémoire disponible, diffusez par blocs
avec `BufReader` plutôt que de charger l'intégralité du fichier en mémoire.

## Écrire un fichier {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // vider explicitement le tampon
    Result.Ok(())
}
```

### Écritures atomiques {#atomic-writes}

Un plantage entre `File.create` et `flush` laisse un fichier incomplet. Pour
les données critiques, écrivez dans un fichier voisin, videz le tampon et
synchronisez-le sur disque, puis renommez-le à la place du fichier cible —
POSIX garantit que le renommage est atomique au sein d'un même système de
fichiers :

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // tampon -> File
        w.get_ref().sync_data()?;                       // File -> disque
    }
    fs.rename(&tmp.as_path(), path)?;                   // atomique
    Result.Ok(())
}
```

`sync_data` demande au système d'exploitation de vider les données du fichier
vers le stockage stable ; sans cela, des octets peuvent ne subsister que dans
le cache de pages du système d'exploitation après le retour de `flush`.

## Ajouter à la fin d'un fichier {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## Piège — oublier de vider le tampon (`flush`) {#pitfall-forgetting-to-flush}

L'implémentation de `Drop` pour `BufWriter` effectue un vidage au mieux, en
ignorant toute erreur d'E/S (`let _ = self.flush_buf()`). Pour les écritures
critiques, appelez toujours `.flush()?` avant que le rédacteur ne sorte de
portée afin que les erreurs se propagent :

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propage les erreurs
    Result.Ok(())
}
```

## Copier, renommer, supprimer {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atomique au sein du système de fichiers
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // échoue s'il n'est pas vide
    fs.remove_dir_all(dir)?;                            // récursif
    Result.Ok(())
}
```

## Lister un répertoire {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir` renvoie un itérateur en flux `ReadDir` plutôt que de matérialiser
une `List`. Appelez `entry.path()` pour son `Path`, `entry.file_name()` pour
`&Text`, `entry.file_type()` pour `FileType` et `entry.metadata()?` pour
`Metadata`.

### Parcours récursif {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()` renvoie directement `FileType` (et non un `IoResult`).

## Métadonnées de fichier {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` renvoient des secondes Unix sous forme d'`Int`.
    // `permissions()` renvoie `Permissions` ; appelez `.mode()` pour obtenir les bits de mode numériques.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Liens symboliques {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // créer un lien symbolique
    let _meta = fs.symlink_metadata(link_path)?;        // ne suit pas le lien
    fs.read_link(link_path)                             // renvoie IoResult<PathBuf>
}
```

## Permissions {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Construisez `Permissions` via `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Lire le mode actuel, activer les bits d'exécution et le réécrire :
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Fichiers projetés en mémoire {#memory-mapped-files}

:::caution{title="Non disponible"}
`core.io` n'inclut pas de module de projection en mémoire (`core.io.mmap`,
`Mmap` et `MmapMut` n'existent pas). Pour parcourir de gros fichiers sans les
charger intégralement d'un seul coup, lisez des blocs de taille fixe via
`BufReader` :

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // Passez une sous-tranche d'octets `&mut chunk[..]` à `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Entrées/sorties asynchrones {#async-i-o}

`core.io.file` expose `AsyncFile` comme type de descripteur dédié, ainsi que
quatre fonctions libres asynchrones en une seule opération
(`read_to_string_async`, `read_async`, `write_async`, `write_bytes_async`),
prenant toutes `&Text` :

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>` enveloppe un descripteur `Read` tel que `File` et
    // fournit `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Modèle d'exécution pour AsyncFile et next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`, `seek`) et
`BufReader.next_line_async` enveloppent des opérations synchrones de `File` et
s'exécutent sur le fil de scrutation. `AsyncFile` n'implémente pas `Read`, donc
passez `File` (ou `FdReader`) à `BufReader.new`. Pour la scrutation d'E/S non
bloquantes de la plateforme (`io_uring` sous Linux, `kqueue` sous macOS, `IOCP`
sous Windows), utilisez `core.io.engine` directement.
:::

Fonctions libres asynchrones en une seule opération dans `core.io.file` :

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## Gestion des erreurs {#error-handling}

`IoError` est un alias de type pour
`StreamError { kind: IoErrorKind, message: Maybe<Text> }`. Inspectez
`e.kind()` par rapport à `core.io.IoErrorKind` :

| Variante de `IoErrorKind` | Cause typique d'E/S sur fichiers |
|---|---|
| `NotFound` | Le chemin n'existe pas (`ENOENT`). |
| `PermissionDenied` | Permission de lecture, d'écriture ou d'exécution manquante (`EACCES`). |
| `AlreadyExists` | `create_new(true)` sur un chemin existant (`EEXIST`). |
| `InvalidInput` | Chemin, indicateur ou argument invalide (`EINVAL`). |
| `InvalidData` | UTF-8 invalide rencontré dans `read_to_string` ou `next_line`. |
| `Interrupted` | Un signal a interrompu l'appel système (`EINTR`). |
| `UnexpectedEof` | Fin de fichier atteinte avant la fin d'une lecture. |
| `WriteZero` | L'appel d'écriture s'est terminé avec zéro octet écrit. |
| `OutOfMemory` | Épuisement des allocations ou de la mémoire noyau (`ENOMEM`). |
| `Unsupported` | Opération non prise en charge sur la cible actuelle. |
| `Other` | Erreur système ou d'E/S non classifiée (consultez `e.message()`). |

`IoError` implémente `Display`, donc `f"{e}"` produit un diagnostic lisible.
Consultez [language/error-handling](/fr/docs/language/error-handling) pour les
motifs de propagation d'erreurs.

## Tester avec un système de fichiers virtuel {#testing-with-a-virtual-filesystem}

`core.io.fs` et `core.io.file` invoquent directement les appels au système de
fichiers du système d'exploitation. Lorsque vous souhaitez que des tests
unitaires isolent l'accès au système de fichiers sans toucher au disque,
programmez par rapport au contexte standard `FileSystem` dans
`core.context.standard` (`read_text`, `read_bytes`, `write_text`,
`write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). La bibliothèque
standard ne livre pas de fournisseur en mémoire intégré ; les tests fournissent
donc leur propre implémentation légère adossée à une table :

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Liez votre implémentation de test avec `provide FileSystem = ... in { ... }`
afin que les appelants typés avec `using [FileSystem]` lisent depuis la mémoire
plutôt que depuis le système de fichiers hôte.

## Voir aussi {#see-also}

- **[`stdlib/io`](/fr/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` et `AsyncFile`.
- **[`stdlib/text`](/fr/docs/stdlib/text)** — `Text.from_utf8`, itération sur
  les lignes et utilitaires d'encodage.
- **[`stdlib/sys`](/fr/docs/stdlib/sys)** — chemins, environnement et
  descripteurs de fichiers.
- **[Tutoriel outil en ligne de commande](/fr/docs/tutorials/cli-tool)** — un
  projet qui combine les entrées/sorties sur fichiers avec la configuration et
  les rapports.

---
sidebar_position: 1
title: io
description: "Fichiers, chemins, entrées-sorties standard, processus, protocoles Read/Write, E/S tamponnées."
status: partial
status_detail: "La conformité sous l’interpréteur couvre les chemins purement de données et de construction à travers les sous-modules d’E/S. Les opérations read/write/seek de Reader, Writer, Cursor et File restent limitées par la distribution de méthodes sensible à la portée de mount. Les E/S réelles et l’exécution de processus nécessitent une couverture par fixtures distincte."
status_defects:
  - area: "io.protocols"
    summary: "La distribution des adaptateurs Read/Write par défaut et les tests de régression d’alias Cursor passent sous l’interpréteur ; la parité native de Niveau 1 reste en attente de vérification complète"
  - area: "io.file"
    summary: "Les appels système Windows pour File lient les enveloppes kernel32/common au niveau source ; l’exécution native sur des runners Windows reste non vérifiée"
  - area: "io.fs"
    summary: "FileType expose 4 variantes (File, Dir, Symlink, Unknown) plutôt que l’ensemble des types de fichiers spéciaux POSIX"
  - area: "io.process"
    summary: "Command.{spawn,output,status} renvoient Result<_, Text> au lieu de IoResult<T> ; Output.stdout renvoie Text plutôt que des octets bruts"
  - area: "io.engine"
    summary: "Le sondage d’E/S asynchrones via IoEngine.poll reste partiel selon les plateformes"
locale: "fr"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/fr/docs/stdlib/io"
---

# `core.io` — Fichiers, chemins, flux, processus {#core-io-files-paths-streams-processes}

E/S sur fichiers, manipulation de chemins, flux standard, processus enfants,
flux tamponnés et famille de protocoles `Read`/`Write`/`Seek`/`BufRead`.
`core.io` réside dans l’**Anneau 2 (`data`)** ; les protocoles d’E/S asynchrones
(`AsyncRead`, `AsyncWrite`, `AsyncBufRead`) résident dans
[`core.async.io_protocols`](/fr/docs/stdlib/async) (Anneau 3).

### Prélude (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` réexporte :

- **Erreurs :** `IoError`, `IoResult`
- **Protocoles synchrones :** `Read`, `Write`, `BufRead` (`AsyncRead` et `AsyncWrite` résident dans `core.async.io_protocols`, pas dans `core.io.prelude`)
- **Types :** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Fonctions :** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir`, et (sous Linux, macOS et Windows) `read_dir`

Au niveau du chapeau `core.io`, `core.io.copy` est l’utilitaire de copie de
flux issu de `core.io.buffer` (utilisez `core.io.fs.copy` pour la copie de
fichier à fichier), et `Cursor<T>` est monté depuis `core.io.buffer`.

## Choisir une abstraction d’E/S {#choosing-an-io-abstraction}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Flux génériques d’octets ou de lignes et classification structurée des erreurs d’E/S | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Ouvrir, créer, lire ou écrire des fichiers du système d’exploitation avec drapeaux explicites | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Réduire le surcoût des appels système ou se positionner dans des tampons d’octets en mémoire | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Manipuler des chemins, parcourir des répertoires et inspecter les permissions/métadonnées | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Flux standard de console ou lancement de processus enfants externes du système d’exploitation | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Flux asynchrones non bloquants ou multiplexage d’événements par plateforme (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/fr/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Démarrage rapide {#quick-start}

```verum
mount core.io.path.{Path, PathBuf};
mount core.io.buffer.{BufferCursor, DEFAULT_BUF_CAPACITY};
mount core.io.protocols.{IoErrorKind, StreamError, SeekFrom};

fn main() {
    let mut dir = PathBuf.from(&"/var/log");
    dir.push(&Path.from_str(&"verum"));
    dir.push(&Path.from_str(&"app.log"));
    let path = dir.as_path();
    assert_eq(path.file_name().unwrap(), "app.log");
    assert_eq(path.extension().unwrap(), "log");

    let mut cursor = BufferCursor.new([0x48_u8, 0x69_u8]);
    assert_eq(cursor.position(), 0);
    cursor.set_position(2);
    assert_eq(cursor.position(), 2);

    let err = StreamError.new(IoErrorKind.NotFound);
    assert(err.kind() is IoErrorKind.NotFound);
    let _seek = SeekFrom.Start(0);
    assert_eq(DEFAULT_BUF_CAPACITY, 8192);
}
```

## Recettes d’E/S courantes {#common-io-recipes}

| Tâche | API | Module |
|---|---|---|
| Lire ou écrire un fichier entier | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Tamponner de petites lectures/écritures répétées | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Tampon d’octets en mémoire avec positionnement (`seek`) | `BufferCursor<T>` (alias `Cursor<T>`) | `core.io.buffer` |
| Construire et inspecter des chemins de fichiers | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Parcourir des répertoires et inspecter les métadonnées | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Lancer un processus enfant | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| E/S de flux asynchrones non bloquantes | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Statut des sous-modules {#submodule-status}

| Module | Statut | Suite de conformité |
|---|---|---|
| `protocols.vr` | **partiel** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 variantes), `StreamError`, `SeekFrom`, la correspondance `errno` POSIX et `IoResult` sont couverts ; certains appels de méthodes de protocole restent limités par le masquage par nom nu. |
| `buffer.vr` | **partiel** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — constantes de capacité de tampon (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) et construction de `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader` et `BufWriter`. |
| `path.vr` | **partiel** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — surface immuable de `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), variantes de `Component`, ainsi que construction et mutation `push` de `PathBuf`. |
| `stdio.vr` | **partiel** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — fonctions fabriques (`stdin`/`stdout`/`stderr`), enveloppes de verrou et `print`/`println`/`eprint`/`eprintln` ; les enveloppes de verrou agissent comme des descripteurs marqueurs sans exclusion mutuelle. |
| `file.vr` | **partiel** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — constantes `O_*`, constructeur fluide `OpenOptions`, fabrique `File.options` et liaisons d’appels système multiplateformes Linux/macOS/Windows (les tests d’exécution tournent actuellement sur des hôtes POSIX). |
| `fs.vr` | **partiel** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 variantes), aller-retour de mode `Permissions`, et opérations POSIX ainsi que Windows sur les répertoires, métadonnées et `ReadDir`. |
| `process.vr` | **partiel** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 variantes), `ExitStatus` sur l’encodage `waitpid` POSIX et constructeur fluide `Command`. |
| `core.async.io_protocols` | **partiel** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — construction des futures de lecture, d’écriture et de vidage (*flush*), ainsi que le sondage de `WriteFuture<W>.await` propriétaire sur l’attente, la progression partielle, les tampons vides, `WriteZero` et les erreurs d’E/S. |
| `engine.vr` | **partiel** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — constantes de capacité et lois des drapeaux `Read`/`Write`/`ReadWrite` de `IoEvent`. |
| `mod.vr` | **partiel** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias `IoError` pour `StreamError` et accessibilité de `IoErrorKind` / `SeekFrom` / `IoResult` / `print` via `core.io.*`. |

| Fichier source | Contenu |
|---|---|
| `protocols.vr` | Protocoles `Read`, `Write`, `Seek`, `BufRead` ; `StreamError`, `IoErrorKind` (20 variantes), `IoResult<T>`, `SeekFrom` ; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take` ; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` ; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>` ; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter` ; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND` ; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (et verrous) ; `print`/`println`/`eprint`/`eprintln` ; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 variantes : Prefix, RootDir, CurDir, ParentDir, Normal) ; `MAIN_SEPARATOR` ; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 variantes : File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions` ; opérations sur le système de fichiers (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader` ; `IntoInnerError<W>` ; `copy`, `read_all` ; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 variantes : Inherit, Piped, Null) ; `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket` ; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096` ; multiplexeur par plateforme (kqueue / epoll / IOCP) |

---

## Types d’erreur {#error-types}

```verum
type StreamError is {
    kind: IoErrorKind,
    message: Maybe<Text>,
};

type IoErrorKind is
    | NotFound           // ENOENT
    | PermissionDenied   // EACCES
    | ConnectionRefused  // ECONNREFUSED
    | ConnectionReset    // ECONNRESET
    | ConnectionAborted  // ECONNABORTED
    | NotConnected       // ENOTCONN
    | AddrInUse          // EADDRINUSE
    | AddrNotAvailable   // EADDRNOTAVAIL
    | BrokenPipe         // EPIPE
    | AlreadyExists      // EEXIST
    | WouldBlock         // EAGAIN
    | InvalidInput       // EINVAL
    | InvalidData
    | TimedOut           // ETIMEDOUT
    | WriteZero
    | Interrupted        // EINTR
    | UnexpectedEof
    | OutOfMemory        // ENOMEM
    | Unsupported
    | Other;             // générique (porte un champ message optionnel)

type IoResult<T> is Result<T, StreamError>;

// Alias public : IoError == StreamError. Les deux noms acceptent la même valeur.
type IoError is StreamError;
```

### Constructeurs {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // codes stables POSIX figés
StreamError.from_errno(errno: Int) -> StreamError            // alias de from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // à partir d’une erreur OS de la plateforme
```

### Accesseurs {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Table errno stable POSIX {#posix-stable-errno-table}

Ces codes produisent le même `IoErrorKind` sur toutes les plateformes :

| errno | code | sorte |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Les codes hors de cette table passent par `io_error_kind_from_os_code`,
qui est conditionné par `@cfg` selon la plateforme — Linux et macOS se chevauchent avec
des valeurs numériquement conflictuelles (p. ex. sous Linux EAGAIN=11 entre en collision avec
macOS EDEADLK=11), si bien qu’une table unique partagée produirait une mauvaise classification silencieuse. Voir
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213) pour le répartiteur complet par plateforme.

---

## Protocoles Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // défaut
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // défaut ; réessaie sur EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // défaut
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Un lecteur chaîné possède les deux lecteurs d’entrée. Une lecture dans une destination vide
renvoie zéro sans appeler aucun des deux lecteurs. Si le premier lecteur renvoie une
erreur, la lecture non vide suivante le réessaie. Une fois que ce lecteur renvoie zéro pour une destination
non vide, toutes les données suivantes proviennent du second lecteur.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // défaut ; réessaie sur EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // défaut
}
```

Un écrivain peut mettre à jour son propre état pendant `write` ou `flush`. L’emprunt de
l’écrivain prend fin au retour de la méthode. Une implémentation avec tampon conserve les
octets dont elle a besoin après l’appel.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // défaut
    fn rewind(&mut self) -> IoResult<()>;                             // défaut
    fn stream_len(&mut self) -> IoResult<Int>;                        // défaut
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // défaut
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` ajoute les octets à la liste fournie et inclut le premier
délimiteur correspondant. Il renvoie le nombre d’octets ajoutés. Tous les octets
suivant le délimiteur restent disponibles pour la lecture suivante. En fin d’entrée,
il renvoie zéro lorsqu’il n’a ajouté aucun octet.

### Variantes asynchrones {#async-variants}

```verum
// core/async/io_protocols.vr — les protocoles sont basés sur POLL. Ce sont
// eux que vous IMPLÉMENTEZ, et aucune de leurs méthodes n’est une `async fn`.
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>)
        -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>)
        -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context)    -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

Utilisez `read_async(reader, input)`, `write_async(writer, bytes)` et
`flush_async(writer)` pour créer des futures. L’attente (`await`) de `write_async(writer, bytes)`
renvoie le nombre total d’octets ou l’erreur d’E/S de l’écrivain.

Chaque appel à `poll_write` remet à l’écrivain une liste possédée contenant les
octets non écrits. L’écrivain peut conserver cette liste. Lorsqu’il renvoie
`Poll.Pending`, il signale une progression nulle. Le sondage suivant réessaie la même fenêtre.
Lorsque l’écrivain signale un décompte partiel positif, le future réveille la tâche
et envoie le suffixe restant lors du sondage suivant. Une entrée vide s’achève
avec zéro. Pour une entrée non vide, un décompte nul produit `WriteZero`. Un décompte
négatif ou supérieur à la fenêtre proposée produit `InvalidData`.

Attendre un `WriteFuture<W>` propriétaire — comme `WriteFuture<TcpStream>.await` —
résout directement sa sortie `IoResult<Int>` à travers des alias de types génériques
et renommés lors de la compilation avec l’archive embarquée de la bibliothèque
standard. Les futures qui empruntent un flux ou un tampon local au lieu de posséder
leur écrivain et leur tampon sont rejetées par la vérification d’emprunts (`E312`).

:::caution{title="Les noms de commodité se trouvent sur les types concrets, pas sur les protocoles"}

`AsyncRead`, `AsyncWrite` et `AsyncBufRead` sont des protocoles fondés sur le sondage (*poll*) ;
`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` et `AsyncLines` n’existent pas sur ces
protocoles. Les méthodes asynchrones de commodité se trouvent sur les types concrets :

| Opération | Méthode | Type |
|---|---|---|
| Lire la ligne suivante de manière asynchrone | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Lire les octets restants de manière asynchrone | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Écrire tous les octets de manière asynchrone | `write_all(&[Byte])` | `AsyncFile` |
| Lire le texte UTF-8 restant de manière asynchrone | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` renvoie `Maybe<Text>` avec `Maybe.None` pour signaler EOF,
plutôt qu’un nombre d’octets où `0` signale EOF. Écrivez une boucle explicite
pour itérer sur les lignes de manière asynchrone.

`AsyncFile` et `BufReader<FdReader>.next_line_async` exécutent des E/S de
fichiers synchrones sur le fil de sondage (« synchrone-sous-asynchrone »).

:::

`AsyncFile` encapsule des opérations synchrones de `File` sur le fil de
sondage ; le routage direct de disponibilité `io_uring` / `kqueue` / IOCP via
`core.io.engine.IoEngine.poll` reste partiel.

---

## Opérations sur les fichiers {#file-operations}

### Ouverture {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // lecture seule
File.create(path: &Text) -> IoResult<File>          // tronque/crée en écriture
File.create_new(path: &Text) -> IoResult<File>      // échoue s’il existe déjà

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // échoue s’il existe déjà
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Méthodes de `File` {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Implémente Read, Write, Seek, Drop, Clone
```

### Utilitaires de commodité (niveau fichier) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Le module chapeau `core.io` réexporte `file.read` sous le nom `read_file` et
`file.write` sous le nom `write_file` afin que les noms de fonctions nus ne
masquent pas les méthodes de protocole `Read.read` ou `Write.write`.

`core.io.file.read_async(&path).await` renvoie la séquence complète d’octets,
y compris une liste vide pour un fichier vide. L’ouverture d’un fichier manquant produit une
erreur d’E/S dont la sorte est `IoErrorKind.NotFound`.

`AsyncFile` possède son descripteur. La sortie de portée le ferme. `get_ref()` et
`get_mut()` empruntent le `File` sous-jacent. `into_inner()` consomme l’enveloppe
et transfère le descripteur ouvert au `File` renvoyé.

### Constantes de drapeaux d’ouverture (stables POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Les bits modificateurs (CREAT/EXCL/TRUNC/APPEND) ont chacun un seul bit à 1 et sont
disjoints deux à deux — vérifié par `law_modifier_flags_pairwise_disjoint` dans `core-tests/io/file/property_test.vr`.

---

## E/S tamponnées {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // capacité par défaut 8192
BufReader.with_capacity(capacity: Int, R)           // bornée à MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // capacité par défaut 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // nombre d’octets en tampon
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // vide sur '\n'

// Utilitaires
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` lit jusqu’à EOF et achève chaque écriture avant de lire le bloc suivant.
Il renvoie le nombre d’octets copiés. `read_all` renvoie les octets dans l’ordre de la
source. Les deux utilitaires réessaient les lectures interrompues, et l’implémentation par défaut de `write_all`
réessaie les écritures interrompues. Un lecteur ou écrivain qui signale un décompte négatif
ou supérieur à la tranche fournie provoque `InvalidData`. Une écriture nulle
alors qu’il reste des octets provoque `WriteZero`.

Après une écriture courte suivie d’une erreur, `BufWriter` conserve le suffixe
non écrit. Réessayer `flush()` reprend à son premier octet. Si `into_inner()`
renvoie une `IntoInnerError`, sa méthode `into_inner()` récupère l’écrivain tamponné.

`LineWriter.write()` renvoie le nombre d’octets d’entrée acceptés. Si un
vidage échoue après qu’il a accepté une partie d’une ligne, l’écriture suivante, un vidage
explicite ou `into_inner()` signale l’erreur. Réessayez à partir du décompte d’octets signalé.

### Curseur {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` est l’alias canonique de `BufferCursor<T>` dans `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Pour Cursor<List<Byte>> : implémente Read + Write + Seek + BufRead.
```

Pour une liste d’octets possédée ou une tranche d’octets empruntée, lire à la fin ou au-delà renvoie zéro et préserve la position du curseur ainsi que les octets de destination. Une position de lecture négative renvoie `InvalidInput`. Pour une liste possédée, `fill_buf()` renvoie une tranche vide à EOF, et `consume(n)` avance d’au plus le nombre d’octets disponibles.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // l’appelant ferme
FdReader.from_owned_fd(fd: Int) -> FdReader         // la destruction ferme
r.raw_fd() -> Int

// Implémente Read. Fait le pont vers verum_fd_read_chunk du runtime
// qui gère les réessais EINTR en interne.
```

### Traitement idiomatique par lignes {#idiomatic-line-processing-post-io-1}

> **Limitation connue — interpréteur uniquement :** Sous compilation AOT,
> `BufReader.read_until` déclenche une faute dès la première ligne car sa boucle
> interne `available.iter().enumerate()` perd la convention de référence de
> l’itérateur interne à travers l’adaptateur générique. La lecture orientée ligne
> via `BufReader.lines()` est donc réservée à l’interpréteur ; `read_to_string`
> et `write` fonctionnent sur les deux niveaux.

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Result.Ok(count)
}
```

---

## Flux standard {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Verrouillage (enveloppes marqueurs — ne fournissent pas d’exclusion mutuelle) :
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Fonctions d’affichage (libres, sans IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Utilitaires de lecture {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // sans le saut de ligne final
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path et PathBuf {#path-and-pathbuf}

`Path` est une valeur Verum immuable contenant un `Text` ; `PathBuf` est son
équivalent mutable. Tous deux sont en UTF-8 valide.

### Construction {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspection {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix : commence par / ; Windows : lettre de lecteur ou UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias de is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name sans extension
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // par composant
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // interroge le fs
p.is_file() -> Bool / p.is_dir() -> Bool           // utilisez fs.is_symlink(&p) pour les liens symboliques
```

### Mutation (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // ajoute avec séparateur
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // renvoie false à la racine
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // Lettre de lecteur Windows (p. ex. "C:") ou UNC
    | RootDir                   // "/" ou "\\" en tête
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some pour Prefix/Normal, None pour le reste
c.to_text() -> Text             // RootDir → "/", CurDir → ".", etc.
```

`PathBuf.as_path()` renvoie un `Path` possédé. L’appelant peut le conserver après
que le tampon sort de portée. Modifier le tampon laisse le texte du chemin
renvoyé intact.

### Canonicalisation {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // résolution lexicale "." / "..", sans accès fs
fs.canonicalize(&path) -> IoResult<PathBuf>   // résout les liens symboliques (accède au disque)
```

La normalisation lexicale préserve les octets UTF-8 de chaque composant ordinaire de chemin. Elle supprime `.` et annule un composant précédent pour chaque `..`. Un chemin absolu s’arrête à sa racine. Un chemin relatif conserve les composants `..` en tête, et un résultat vide devient `.`. Sous Unix, une barre oblique inverse est un caractère ordinaire de nom de fichier. Les chemins Windows utilisent des préfixes de lecteur ou UNC et acceptent l’un ou l’autre séparateur entre composants.

### Constantes {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Opérations sur le système de fichiers {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // suit les liens symboliques
fs.symlink_metadata(&path) -> IoResult<Metadata>     // ne suit pas les liens symboliques
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // comme mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // doit être vide
fs.remove_dir_all(&path) -> IoResult<()>            // récursif
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // renvoie les octets copiés
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // itérateur de DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // récursif

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Importez `read_dir` depuis `core.io.fs`, `core.io` ou `core.io.prelude` sous Linux,
macOS et Windows. Sous FreeBSD, l’itérateur est indisponible. L’implémentation Windows
utilise des chemins larges (*wide paths*) et rejette les noms UTF-16 mal formés.
Le parcours de répertoires et la résolution de liens sous Windows manquent de
validation de bout en bout.

Un lien pendant (*dangling link*) possède ses propres métadonnées. L’appel à `symlink_metadata` dessus
renvoie une valeur avec `is_symlink()` positionné. L’appel à `metadata` renvoie l’erreur
issue de la recherche de sa cible manquante.


### `Metadata` {#metadata}

```verum
m.len() -> Int
m.is_file() / m.is_dir() / m.is_symlink() -> Bool
m.file_type() -> FileType
m.permissions() -> Permissions
m.modified_secs() -> Int
m.accessed_secs() -> Int
m.created_secs() -> Int
m.is_readonly() -> Bool
```

### `FileType` {#filetype}

```verum
type FileType is
    | File
    | Dir
    | Symlink
    | Unknown;
```

| Méthode | Renvoie |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Note :** Le type `FileType` à 4 variantes regroupe les 8 types POSIX
> (les périphériques bloc / caractère, fifo et socket tombent dans `Unknown`). Les consommateurs
> ayant besoin de l’ensemble complet doivent inspecter les bits de mode du fichier de la plateforme via
> son interface `stat` bas niveau. Les tests POSIX `S_IS*` décrivent des classifications
> de bits ; ils n’exigent pas en eux-mêmes de lier libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // masqué bit à bit avec PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit d’écriture du propriétaire (S_IWUSR) désactivé
p.set_readonly(readonly: Bool)
```

> **Note :** Défini sous `@cfg(unix)` ; aucun équivalent Windows n’est fourni.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Le parcours récursif de répertoires produit des `IoResult<DirEntry>`.

---

## Processus {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // terminé normalement avec le code 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0 si non terminé par un signal
es.code() -> Int                 // WEXITSTATUS, significatif uniquement si is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // constructeur fluide
type Child is { ... };
```

### Command {#command}

```verum
Command.new(program: Text) -> Command

c.arg(arg: Text) -> &mut Command
c.args(args: &[Text]) -> &mut Command
c.env(key: Text, val: Text) -> &mut Command
c.current_dir(dir: Text) -> &mut Command
c.stdout(cfg: Stdio) -> &mut Command
c.stderr(cfg: Stdio) -> &mut Command
c.stdin(cfg: Stdio) -> &mut Command

c.output() -> Result<Output, Text>
c.status() -> Result<ExitStatus, Text>
c.spawn() -> Result<Child, Text>
```

> **Limitation connue :** Les méthodes de `Command` et `run` renvoient
> `Result<_, Text>` plutôt que `IoResult<_>`, ce qui fait perdre les valeurs
> structurées `IoErrorKind` transportées par le reste de `core.io`.

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.try_wait() -> Result<Maybe<ExitStatus>, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin()
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL / TerminateProcess
child.terminate() -> Result<(), Text>      // SIGTERM / TerminateProcess
child.wait_with_output() -> Result<Output, Text>
```

### Utilitaire `run` {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Moteur d’E/S (`core.io.engine`) {#i-o-engine-core-io-engine}

Multiplexage d’E/S asynchrones natif de la plateforme via `kqueue` (macOS/BSD),
`epoll` (Linux) ou IOCP (Windows), associé à la configuration bas niveau des
sockets (`Socket`) et aux opérations de socket asynchrones adossées au moteur
(`AsyncSocket`). Utilisé en interne par `core.net.*` et le chemin de routage
d’E/S non bloquantes.

### `IoEngine` et `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // bornée dans [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns : -1 bloquant, 0 non bloquant
e.is_ready(fd: Int, event: IoEvent) -> Bool         // sonde de disponibilité sans consommation
e.take_ready(fd: Int, event: IoEvent) -> Bool       // sonde de disponibilité avec consommation
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — utilitaires d’options de socket {#socket-socket-option-helpers}

Méthodes statiques sur espace de noms unitaire encapsulant les intrinsèques
bruts d’options de socket sur un descripteur de fichier :

| Méthode | Signature | Comportement |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Active le mode non bloquant sur `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Rétablit le mode bloquant sur `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Active `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Active `TCP_NODELAY` (désactive l’algorithme de Nagle). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Active `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Lit l’erreur de socket en attente (`SO_ERROR`). |

### `AsyncSocket` — opérations de socket adossées au moteur {#asyncsocket-engine-backed-socket-operations}

Encapsule un descripteur `IoEngine` partagé pour effectuer des opérations
`accept`, `read` et `write` pilotées par la disponibilité avec des délais en
nanosecondes (`-1` bloque indéfiniment, `0` est non bloquant ; les descripteurs
ou tampons invalides et les délais négatifs renvoient `-1`, tandis qu’une lecture
ou écriture de longueur nulle renvoie `0`) :

| Méthode | Signature | Comportement |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Lie les opérations de socket à `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Attend une connexion entrante sur `listen_fd` ; renvoie le fd accepté ou `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Attend la disponibilité en lecture et lit jusqu’à `len` octets dans l’adresse de tampon brute `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Attend la disponibilité en écriture et écrit jusqu’à `len` octets depuis l’adresse de tampon brute `buf`. |

---

## Types utilitaires (dans `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // toujours 0 octet ; implémente Read et AsyncRead
type ByteRepeat is { byte: Byte };   // renvoie indéfiniment l’octet donné ; implémente Read, AsyncRead et byte(&self) -> Byte
type Sink is ();                     // écrivain qui ignore toute entrée ; implémente Write et AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` et `ByteRepeat` implémentent `AsyncRead` (et `Sink` implémente `AsyncWrite`) dans `core.async.io_protocols`, si bien qu’ils peuvent être passés directement à `read_async`, `write_async` et `flush_async`. `ByteRepeat.byte(&self) -> Byte` lit l’octet configuré sans exposer le champ privé.

Le type `Cursor<T>` en mémoire est défini canoniquement dans `core.io.buffer`
comme `public type Cursor<T> is BufferCursor<T>;` (à monter depuis `core.io.buffer`).

### Lecteurs adaptateurs {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T entièrement, puis U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Itérateurs {#iterators}

Chaque itérateur d’E/S dans `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` et `PathIter` —
implémente à la fois `Iterator` et `IntoIterator`, de sorte que chacun peut être
piloté directement dans une boucle `for` (`for anc in path.ancestors() { ... }`,
`for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Limitations connues {#open-defects}

Les limitations suivantes s’appliquent à `core.io` :

| Domaine | Limitation |
|---|---|
| Distribution de méthodes de protocole | Le masquage par nom nu peut rediriger à tort les méthodes `Read`/`Write`/`Seek`/`BufRead` sur les adaptateurs définis dans `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Les séparateurs de chemin finaux nécessitent une gestion prudente aux frontières caractères/octets. |
| Verrous des flux standard | `Stdin.lock`, `Stdout.lock` et `Stderr.lock` agissent comme des enveloppes marqueurs sans exclusion mutuelle. |
| `FileType` | Expose quatre variantes (`File`, `Dir`, `Symlink`, `Unknown`) plutôt que les types de fichiers spéciaux POSIX (périphériques, FIFO, sockets). |
| `Command` / `Output` | `Command.{spawn, output, status}` et `run` renvoient `Result<_, Text>` au lieu de `IoResult<T>`, et `Output.stdout`/`stderr` renvoient `Text` plutôt que des octets bruts (les champs `stdout_bytes`/`stderr_bytes` contiennent les octets bruts). |
| `ExitStatus` (Windows) | Stocke directement le code de sortie brut du processus Windows (`is_exited()` vaut toujours `true` ; `is_signaled()` vaut toujours `false`, `signal()` vaut `0`). |
| `IoEngine` | Le multiplexage d’E/S asynchrones multiplateforme (`io_uring` / `kqueue` / IOCP) reste partiel. |

:::caution{title="Couverture d’exécution des E/S File sous Windows"}

`core/io/file.vr` lie les opérations de fichiers Windows (`windows_open_file`,
`windows_close_file`, `read_descriptor`, `write_descriptor`,
`windows_seek_file`, `windows_duplicate_file`, `file_size`, `full_fsync` et
`truncate`) via `core.sys.windows.kernel32` et `core.sys.common`, et
`core/io/fs.vr` lie les opérations Windows de répertoires, métadonnées,
suppression, renommage, liens physiques, canonisation, répertoire courant et
`ReadDir`. Toutefois, la conformité d’exécution réelle de bout en bout pour
`File` et `fs` s’exécute actuellement sur **Linux et macOS** ; l’exécution sous
Windows reste non vérifiée sur les runners CI.

:::

---

## Références croisées {#cross-references}

- **[net](/fr/docs/stdlib/net)** — Les sockets TCP/UDP implémentent `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/fr/docs/stdlib/async)** — l’exécuteur qui pilote les E/S asynchrones.
- **[text](/fr/docs/stdlib/text)** — analyse / formatage du texte lu depuis des fichiers.
- **[sys](/fr/docs/stdlib/sys)** — appels système V-LLSI sous-jacents à `fs.*`.

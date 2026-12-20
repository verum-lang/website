---
sidebar_position: 1
title: io
description: "Fichiers, chemins, entrées-sorties standard, processus, protocoles Read/Write, E/S tamponnées."
status: partial
status_detail: "La conformité sous l’interpréteur couvre les chemins purement de données et de construction à travers les sous-modules d’E/S. Les opérations read/write/seek de Reader, Writer, Cursor et File restent limitées par la distribution de méthodes sensible à la portée de mount. Les E/S réelles et l’exécution de processus nécessitent une couverture par fixtures distincte."
status_defects:
  - area: "io.protocols"
    summary: "Sink.write / EmptyReader.read / Cursor.read redirigent à tort vers sys_read/sys_write (masquage par nom nu)"
  - area: "io.protocols"
    summary: "Cursor<T> défini deux fois (protocols.vr + alias buffer.vr)"
  - area: "io.protocols"
    summary: "L’opérateur `?` sur IoResult<T> perd StreamError.kind lors de la propagation de Err"
  - area: "io.path"
    summary: "Dérive d’égalité Text de PathBuf.push via un champ de structure imbriquée (correctif chirurgical appliqué pour la longueur ; la dérive d’égalité demeure)"
  - area: "io.file"
    summary: "Les E/S réelles nécessitent un harnais temp-dir / fixture"
  - area: "io.fs"
    summary: "FileType n’a que 4 variantes (contre 8 en POSIX) — block/char-device/fifo/socket non exposés"
  - area: "io.process"
    summary: "Command.{spawn,output,status} renvoient Result<_,Text> au lieu de IoResult<T> ; Output.stdout renvoie Text et non des octets"
  - area: "io.engine"
    summary: "IoEngine.new/destroy nécessite un harnais de test isolé ; de véritables E/S asynchrones via engine.poll sont encore prévues"
locale: "fr"
canonicalId: "stdlib/io"
canonicalSha256: "c802c2d838714fc3"
slug: "/fr/docs/stdlib/io"
---

# `core.io` — Fichiers, chemins, flux, processus {#core-io-files-paths-streams-processes}

E/S sur fichiers, manipulation de chemins, flux standard, processus et la
famille de protocoles `Read`/`Write`/`Seek`/`BufRead`. Les variantes synchrones
et asynchrones sont toutes deux fournies.

## Statut des sous-modules {#submodule-status}

| Module | Statut | Suite de conformité |
|---|---|---|
| `protocols.vr` | **partiel** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — plus de 60 tests figent IoErrorKind à 20 variantes, StreamError, SeekFrom, la table errno stable POSIX et IoResult. 11 marqués @ignore sur la distribution de méthodes Reader/Writer/Cursor (#io-1). |
| `buffer.vr` | **partiel** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — constantes (DEFAULT_BUF_CAPACITY=8192, MIN_BUF_CAPACITY=64) + construction de FdReader, BufferCursor, BufReader et BufWriter. 7 marqués @ignore sur la surface de méthodes (#io-1). |
| `path.vr` | **partiel** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — plus de 40 tests figent la surface immuable de Path (parent, file_name, file_stem, extension, starts_with, ends_with, strip_prefix), Component à 5 variantes et la construction de PathBuf. La surface mutable de PathBuf (push/pop/set_extension) est partiellement bloquée par #io-4. |
| `stdio.vr` | **partiel** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — fonctions fabriques (stdin/stdout/stderr), construction de verrous, print/println/eprint/eprintln (en conditions réelles, sans panic). Méthodes de lecture/écriture bloquées par #io-1. |
| `file.vr` | **partiel** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — constantes O_* (valeurs stables POSIX), constructeur fluide OpenOptions, fabrique File.options. E/S sur fichiers bloquées par #io-1 + #io-8 (harnais temp-dir). |
| `fs.vr` | **partiel** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — FileType à 4 variantes + prédicats, aller-retour de mode Permissions. Opérations fs réelles bloquées par #io-1 + #io-8. |
| `process.vr` | **partiel** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — Stdio à 3 variantes, ExitStatus sur encodage waitpid POSIX, constructeur fluide Command. Lancement réel bloqué par #io-1 + #io-8. |
| `async_protocols.vr` | **partiel** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — construction des futures de lecture, d’écriture et de vidage (*flush*). Le sondage d’écriture couvre l’attente, la progression partielle, l’achèvement et les erreurs d’E/S. |
| `engine.vr` | **partiel** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — constantes de capacité + lois des drapeaux Read/Write/ReadWrite de IoEvent. Cycle de vie du moteur bloqué par #io-16 (harnais de test isolé). |
| `mod.vr` | **partiel** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias IoError = StreamError vérifié ; accessibilité de IoErrorKind / SeekFrom / IoResult / fn print via `core.io.*`. |

| Fichier source | Contenu |
|---|---|
| `protocols.vr` | Protocoles `Read`, `Write`, `Seek`, `BufRead` ; `StreamError`, `IoErrorKind` (20 variantes), `IoResult<T>`, `SeekFrom` ; `EmptyReader`, `ByteRepeat`, `Sink`, `Cursor<T>`, `Chain`, `Take` ; `BytesIter`, `LinesIter`, `SplitIter` |
| `async_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` ; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>` ; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `BufReader`, `BufWriter` ; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND` ; `read`, `read_to_string`, `write`, `write_bytes` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (et verrous) ; `print`/`println`/`eprint`/`eprintln` ; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 variantes : Prefix, RootDir, CurDir, ParentDir, Normal) ; `MAIN_SEPARATOR` ; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 variantes : File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions` ; opérations sur le système de fichiers (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader` ; `IntoInnerError<W>` ; `copy`, `read_all` ; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 variantes : Inherit, Piped, Null) ; `run` |
| `engine.vr` | `IoEngine`, `IoEvent` ; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096` ; multiplexeur par plateforme (kqueue / epoll / IOCP) |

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

:::caution{title="Les noms de commodité se trouvent sur les TYPES, pas sur les protocoles"}

`read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async` et `lines_async` n’apparaissent nulle part dans `core/`, et ce
bloc déclarait autrefois ces cinq noms comme méthodes de protocole. Trois autres pages
ont été rédigées d’après lui : si vous avez copié
`reader.read_line_async(&mut line).await` depuis ce site, c’est de là
qu’il venait.

Les CAPACITÉS existent — sous d’autres noms, sur des types concrets :

| ce que vous vouliez | ce qu’il faut appeler | sur |
|---|---|---|
| `read_line_async` | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader` |
| `read_to_end_async` | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| `write_all_async` | `write_all(...)` | `AsyncFile` |
| `read_to_string` | `read_to_string(&mut Text)` | `AsyncFile` |

Notez le changement de FORME sur la première ligne : `next_line_async` répond
`Maybe<Text>` — `Maybe.None` signifie EOF — là où le fictif
`read_line_async` répondait un nombre d’octets et où `0` signifiait EOF. Un code
traduit nom pour nom bouclera à l’infini.

`lines_async` et le type `AsyncLines` n’ont pas d’équivalent : écrivez la
boucle. Et les méthodes asynchrones de `AsyncFile` sont aujourd’hui en mode synchrone-sous-asynchrone
(`next_line_async` est littéralement `self.next_line()`), ce qui relève de la même
réserve que le paragraphe ci-dessous.

:::

L’implémentation actuelle des E/S asynchrones exécute des E/S synchrones sur un thread de travail
(« synchrone-sous-asynchrone ») — le véritable routage `io_uring` / `kqueue` / IOCP via
`core.io.engine.IoEngine.poll` figure sur la feuille de route (tâche #io-15).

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

// Implémente Read, Write, Seek, AsyncRead, AsyncWrite
```

### Utilitaires de commodité (niveau fichier) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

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
disjoints deux à deux — vérifié par `core-tests/io/file/property_test.vr::law_modifier_flags_pairwise_disjoint`.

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
bw.buffer_len() -> Int                              // actuellement en tampon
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
// `Cursor<T>` est un alias de `BufferCursor<T>` (voir défaut ouvert §1 — collision d’alias avec Cursor de protocols.vr).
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

### Traitement idiomatique par lignes (après #io-1) {#idiomatic-line-processing-post-io-1}

> **Défaut ouvert — ce motif plante sous AOT.** Vérifié
> sur `docs/by-example/19-file-io` : l’interpréteur affiche chaque ligne et
> le binaire AOT écrit puis lit correctement le fichier, puis déclenche une faute dans
> `BufReader.read_until` dès la première itération. L’adresse fautive EST
> la donnée — un fichier commençant par `line one…` faute à `0x6c` (`'l'`), un autre
> commençant par `Zebra…` à `0x5a` (`'Z'`), à la même instruction dans les deux cas — ainsi
> la boucle déréférence la VALEUR de l’élément là où elle attend une référence.
> La cause se situe un étage plus bas : `read_until` parcourt
> `available.iter().enumerate()`, et un adaptateur générique d’itérateur efface
> la convention de référence utilisée par son producteur interne. Tant que ce défaut reste ouvert,
> la lecture ligne par ligne est réservée à l’interpréteur ; `read_to_string` et `write` ne sont touchés à aucun des deux
> niveaux.

```verum
fn process_lines(path: &Path) -> IoResult<Int> {
    let f = File.open(path.as_str())?;
    let mut reader = BufReader.new(f);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;
        if line.starts_with("ERROR") { count = count + 1; }
    }
    Ok(count)
}
```

---

## Flux standard {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Verrouillage (actuellement un marqueur sans effet — aucune exclusion mutuelle réelle, voir tâche #io-7) :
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
Path.from_str(s: &str) -> Path                     // littéral de chaîne brut

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &str) -> PathBuf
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
p.is_file() -> Bool / is_dir() / is_symlink()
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

> **Défaut ouvert** (#io-4) : `PathBuf.push` d’un composant relatif présente
> une dérive d’égalité `Text` après la concaténation séparateur+suffixe. Le
> contenu en octets est correct (longueur 15 pour `/home/user` + `docs`), mais
> `Text.eq` direct entre la forme construite par `push` et la forme construite par littéral
> échoue — probablement un invariant de `Text` (état petite-chaîne-en-ligne ou
> cache de hachage) non préservé à travers la chaîne `push`/`push_str` via un accès
> à un champ de structure imbriquée. Un correctif chirurgical a été livré pour la longueur (était 28 →
> désormais 15) ; la dérive d’égalité est figée dans
> [`core-tests/io/path/regression_test.vr §A`](https://github.com/verum-lang/verum/blob/main/core-tests/io/path/regression_test.vr).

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
Le parcours de répertoires et la résolution de liens doivent encore être testés sous Windows.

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

| | |
|---|---|
| `ft.is_file() -> Bool` |  |
| `ft.is_dir() -> Bool` |  |
| `ft.is_symlink() -> Bool` |  |


> **Note** (#io-10) : Le type `FileType` à 4 variantes regroupe les 8 types POSIX
> (les périphériques bloc / caractère, fifo et socket tombent dans `Unknown`). Les consommateurs
> ayant besoin de l’ensemble complet doivent inspecter les bits de mode du fichier de la plateforme via
> son interface `stat` bas niveau. Les tests POSIX `S_IS*` décrivent des classifications
> de bits ; ils n’exigent pas en eux-mêmes de lier libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // masqué bit à bit avec PERM_MASK
p.readonly() -> Bool                     // aucun bit d’écriture positionné
p.set_readonly(readonly: Bool)
```

> **Note** (#io-11) : Pas encore d’équivalent Windows.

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

type Output is { ... };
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

> **Défaut ouvert** (#io-13) : `Command` renvoie `Result<_, Text>` et non
> `IoResult<_>` — ce qui perd l’information structurée `IoErrorKind` que transporte le
> reste de `core.io`. À migrer vers `IoResult<T>` dans une prochaine
> version.

### Child {#child}

```verum
child.id() -> Int
child.wait() -> Result<ExitStatus, Text>
child.write_stdin(data: &[Byte]) -> Result<Int, Text>
child.close_stdin() -> &mut Self
child.signal(sig: Int) -> Result<(), Text>
child.kill() -> Result<(), Text>           // SIGKILL
child.terminate() -> Result<(), Text>      // SIGTERM
```

### Utilitaire `run` {#run-convenience}

```verum
run(cmd: Text) -> IoResult<Output>
```

---

## Moteur d’E/S (multiplexeur asynchrone) {#i-o-engine-async-multiplexer}

E/S asynchrones natives de la plateforme via `kqueue` (macOS/BSD), `epoll` (Linux)
ou IOCP (Windows). Utilisé en interne par `core.net.*` et le chemin
de routage d’E/S asynchrones à long terme.

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine

IoEvent.Read() -> IoEvent           // flags = 1
IoEvent.Write() -> IoEvent          // flags = 2
IoEvent.ReadWrite() -> IoEvent      // flags = 3 = Read | Write

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int
e.is_ready(fd: Int, event: IoEvent) -> Bool
e.take_ready(fd: Int, event: IoEvent) -> Bool
e.destroy()
e.is_valid() -> Bool
```

---

## Types utilitaires (dans `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // toujours 0 octet
type ByteRepeat is { byte: Byte };   // renvoie indéfiniment l’octet donné
type Sink is ();                     // écrivain qui ignore toute entrée
type Cursor<T> is { inner: T, pos: Int };  // Read/Write/Seek en mémoire

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

> **Défaut ouvert** (#io-2) : `Cursor<T>` est également défini dans `buffer.vr`
> via l’alias `Cursor<T> = BufferCursor<T>`. La résolution par premier arrivé
> au point de `mount` choisit silencieusement une définition plutôt que l’autre.
> Correctif tactique : importer directement depuis un chemin spécifique.

### Lecteurs adaptateurs {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // T entièrement, puis U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Itérateurs {#iterators}

```verum
type BytesIter<R: Read>;             // Iterator<IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator<IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator<IoResult<List<Byte>>>
```

---

## Défauts ouverts {#open-defects}

Les classes de défauts suivantes sont suivies dans `core-tests/io/<sub>/audit.md` :

| Étiquette | Titre | Périmètre |
|---|---|---|
| #io-1 | `lookup_function` sensible à la portée de `mount` pour la distribution de méthodes | Génération de code VBC 3–5 jours ; bloque la distribution de méthodes Read/Write/Seek/BufRead sur les types définis dans protocols.vr |
| #io-2 | Dédupliquer `Cursor<T>` entre protocols.vr et buffer.vr | Refactoring stdlib 0,5 jour après #io-1 |
| #io-4 | Dérive d’égalité `Text` de `PathBuf.push` via champ de structure imbriquée | correctif chirurgical partiel appliqué ; travail plus profond de génération de code VBC 2–3 jours |
| #io-5 | Risque caractère-octet du séparateur final dans `Path.file_name` | stdlib 0,5 jour |
| #io-7 | Verrouillage exclusif réel pour `Stdin.lock` / `Stdout.lock` / `Stderr.lock` | stdlib 1–2 jours |
| #io-8 | Harnais temp-dir / fixture dans core-tests | infra 1 jour |
| #io-9 | Correspondance des drapeaux d’ouverture Windows (O_BINARY etc.) | stdlib 0,5 jour |
| #io-10 | Décider de l’extension de FileType aux 8 types POSIX | conception d’API |
| #io-11 | Implémentation de Permissions pour Windows | stdlib 1–2 jours |
| #io-12 | Accesseurs bruts `Output.stdout_bytes` / `stderr_bytes` | stdlib 0,5 jour |
| #io-13 | Migrer `Command.{spawn,output,status}` vers `IoResult<T>` | stdlib 1 jour |
| #io-14 | Code de sortie Windows complet sur 32 bits dans `ExitStatus` | stdlib 0,5 jour |
| #io-15 | Véritables E/S asynchrones via io_uring / kqueue / IOCP | core.io.engine 1–2 semaines |
| #io-16 | Harnais de test isolé pour `IoEngine` | infra 1 jour |

:::danger{title="Les E/S sur fichiers sous Windows ne sont pas implémentées"}

Les deux lignes Windows ci-dessus (#io-9 correspondance des drapeaux d’ouverture, #io-11 permissions)
donnent l’impression de touches finales sur un portage fonctionnel. Ce n’est pas le cas. **Il n’existe aucune
couche fichiers Windows du tout**, et le chiffre est facile à vérifier :
`core/sys/windows/kernel32.vr` déclare **trois** enveloppes `public fn safe_*`
au total, dont exactement une — `safe_close` — est une opération sur
fichier. `open`, `read`, `write`, `lseek`, `fstat`, `fsync`,
`ftruncate` et `dup` n’ont aucune enveloppe à appeler, et ni `core/io/file.vr`
ni `core/io/fs.vr` ne peuvent les lier. Le bloc `mount` `@cfg(target_os = "windows")`
de `file.vr` lie `safe_close`, `Stat` et
les constantes de drapeaux, et rien d’autre. Celui de `fs.vr` ne lie qu’un seul nom,
`GetFileAttributesW` — une déclaration extern brute sans corps — et ne l’appelle
jamais ensuite, si bien que toute la surface système de fichiers Windows se réduit à un seul `mount` d’une
seule fonction que rien n’atteint.

Tout ce que décrit cette page à propos des fichiers, répertoires et chemins concerne
donc **Linux et macOS**. L’analyse de chemins — `Path`, `PathBuf`,
`Prefix`, `MAIN_SEPARATOR` — est une pure manipulation de texte et fonctionne bien
partout, ce qui explique que les graphies Windows ci-dessus soient réelles. Ouvrir un
fichier ne l’est pas.

Cela est indiqué ici plutôt que laissé à déduire du tableau des lacunes,
car un lecteur qui déploierait sous Windows sur la foi de l’estimation de
« 0,5 jour » de #io-9 le découvrirait à l’exécution.

:::

---

## Références croisées {#cross-references}

- **[net](/fr/docs/stdlib/net)** — Les sockets TCP/UDP implémentent `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/fr/docs/stdlib/async)** — l’exécuteur qui pilote les E/S asynchrones.
- **[text](/fr/docs/stdlib/text)** — analyse / formatage du texte lu depuis des fichiers.
- **[sys](/fr/docs/stdlib/sys)** — appels système V-LLSI sous-jacents à `fs.*`.

---
title: I/O su file
description: Leggere, scrivere, eseguire streaming, ispezionare metadati e attraversare file — in modo sincrono e asincrono.
locale: "it"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/it/docs/cookbook/file-io"
---

# I/O su file {#file-i-o}

Verum suddivide le operazioni sui file tra due moduli complementari sotto `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` e funzioni di utilità
  come `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`,
  `write_bytes_async`) accetta percorsi come `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) accetta percorsi come `&Path`.

Vedi [`stdlib/io`](/it/docs/stdlib/io) per il riferimento completo delle API.

## Avvio rapido {#quick-start}

Scrivi testo UTF-8 con `core.io.file.write`, rileggilo con `read_to_string`,
verifica il contenuto e rimuovi il file temporaneo tramite `core.io.fs.remove_file`:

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

## Leggere un file riga per riga {#read-a-file-line-by-line}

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

:::caution{title="Limitazione nota — BufReader.lines() in AOT"}
L'interprete legge ogni riga, mentre un binario AOT va in fault dentro
`BufReader.read_until` alla prima iterazione quando si itera su
`reader.lines()`. L'iterazione orientata alle righe con `BufReader.lines()`
è attualmente disponibile solo nell'interprete. `fs.read_to_string` seguito
da `Text.lines()` funziona in entrambi i livelli, e `reader.next_line()`
evita il percorso di iterazione su slice di `BufRead.read_until`.
:::

`BufReader.new(file)` avvolge il reader in un buffer da 8 KiB per
impostazione predefinita; per carichi sequenziali elevati, alloca un
buffer più grande:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Leggere l'intero file in una volta {#read-the-whole-file-at-once}

Quando un file sta comodamente in memoria, usa gli helper diretti in
`core.io.fs` (che accettano `&Path`) o in `core.io.file` (che accettano `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Byte:
    let _bytes: List<Byte> = fs.read(path)?;

    // Testo (valida UTF-8 — restituisce InvalidData se non valido):
    let text: Text = fs.read_to_string(path)?;

    // Righe — materializzate immediatamente:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Per file più grandi della memoria disponibile, elabora a blocchi in
streaming con `BufReader` anziché caricare l'intero file in memoria.

## Scrivere un file {#write-a-file}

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
    w.flush()?;                                         // svuota esplicitamente il buffer
    Result.Ok(())
}
```

### Scritture atomiche {#atomic-writes}

Un arresto anomalo tra `File.create` e `flush` lascia un file parziale.
Per dati critici, scrivi su un file adiacente, svuota il buffer,
sincronizzalo su disco e rinominalo al suo posto — POSIX garantisce che
la rinomina sia atomica all'interno dello stesso filesystem:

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
        w.flush()?;                                     // buffer -> File
        w.get_ref().sync_data()?;                       // File -> disco
    }
    fs.rename(&tmp.as_path(), path)?;                   // atomico
    Result.Ok(())
}
```

`sync_data` chiede al sistema operativo di scrivere i dati del file su
memoria persistente; senza di esso, i byte potrebbero rimanere solo nella
page cache del sistema operativo dopo il ritorno di `flush`.

## Aggiungere in coda a un file {#append-to-a-file}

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

## Errore comune — dimenticare di chiamare `flush` {#pitfall-forgetting-to-flush}

L'implementazione di `Drop` per `BufWriter` esegue un `flush` best-effort,
scartando eventuali errori di I/O (`let _ = self.flush_buf()`). Per
scritture critiche, chiama sempre `.flush()?` prima che il writer esca
dallo scope in modo da propagare gli errori:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propaga gli errori
    Result.Ok(())
}
```

## Copiare, rinominare, rimuovere {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atomico nello stesso fs
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // fallisce se non è vuota
    fs.remove_dir_all(dir)?;                            // ricorsivo
    Result.Ok(())
}
```

## Elencare una directory {#list-a-directory}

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

`read_dir` restituisce un iteratore in streaming `ReadDir` anziché
materializzare una `List`. Chiama `entry.path()` per il relativo `Path`,
`entry.file_name()` per `&Text`, `entry.file_type()` per `FileType` e
`entry.metadata()?` per `Metadata`.

### Attraversamento ricorsivo {#recursive-walk}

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

`DirEntry.file_type()` restituisce direttamente `FileType` (non un `IoResult`).

## Metadati dei file {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` restituiscono secondi Unix come `Int`.
    // `permissions()` restituisce `Permissions`; chiama `.mode()` per i bit numerici dei permessi.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Collegamenti simbolici {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // crea symlink
    let _meta = fs.symlink_metadata(link_path)?;        // non segue il collegamento
    fs.read_link(link_path)                             // restituisce IoResult<PathBuf>
}
```

## Permessi {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Costruisci `Permissions` tramite `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Leggi i permessi correnti, imposta i bit di esecuzione e riscrivili:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## File mappati in memoria {#memory-mapped-files}

:::caution{title="Non disponibile"}
`core.io` non include un modulo per il memory mapping (`core.io.mmap`,
`Mmap` e `MmapMut` non esistono). Per scansionare file di grandi
dimensioni senza caricarli tutti insieme, leggi blocchi di dimensione
fissa tramite `BufReader`:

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
        // Passa una subslice di byte `&mut chunk[..]` a `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## I/O asincrono {#async-i-o}

`core.io.file` espone `AsyncFile` come tipo di handle dedicato insieme a
quattro funzioni libere asincrone immediate (`read_to_string_async`,
`read_async`, `write_async`, `write_bytes_async`), tutte con percorso `&Text`:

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
    // `BufReader<R: Read>` avvolge un handle `Read` come `File` e
    // fornisce `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Modello di esecuzione per AsyncFile e next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) e `BufReader.next_line_async` incapsulano operazioni sincrone su
`File` ed eseguono sul thread di polling. `AsyncFile` non implementa
`Read`, quindi passa `File` (o `FdReader`) a `BufReader.new`. Per il
polling I/O non bloccante della piattaforma (`io_uring` su Linux, `kqueue`
su macOS, `IOCP` su Windows), usa direttamente `core.io.engine`.
:::

Funzioni libere asincrone immediate in `core.io.file`:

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

## Gestione degli errori {#error-handling}

`IoError` è un alias di tipo per `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Ispeziona `e.kind()` confrontandolo con `core.io.IoErrorKind`:

| Variante `IoErrorKind` | Causa tipica nell'I/O su file |
|---|---|
| `NotFound` | Il percorso non esiste (`ENOENT`). |
| `PermissionDenied` | Permesso di lettura, scrittura o esecuzione mancante (`EACCES`). |
| `AlreadyExists` | `create_new(true)` su un percorso già esistente (`EEXIST`). |
| `InvalidInput` | Percorso, flag o argomento non valido (`EINVAL`). |
| `InvalidData` | UTF-8 non valido rilevato in `read_to_string` o `next_line`. |
| `Interrupted` | Un segnale ha interrotto la syscall (`EINTR`). |
| `UnexpectedEof` | Fine del file raggiunta prima di completare una lettura. |
| `WriteZero` | Chiamata di scrittura completata con zero byte scritti. |
| `OutOfMemory` | Esaurimento dell'allocazione o della memoria kernel (`ENOMEM`). |
| `Unsupported` | Operazione non supportata sul target corrente. |
| `Other` | Errore di sistema operativo o di I/O non classificato (controlla `e.message()`). |

`IoError` implementa `Display`, quindi `f"{e}"` produce una diagnostica
leggibile. Vedi [language/error-handling](/it/docs/language/error-handling)
per i pattern di propagazione degli errori.

## Testing con un filesystem virtuale {#testing-with-a-virtual-filesystem}

`core.io.fs` e `core.io.file` invocano direttamente le chiamate di
filesystem del sistema operativo. Quando vuoi che i test unitari isolino
l'accesso al filesystem senza toccare il disco, programma contro il
contesto standard `FileSystem` in `core.context.standard` (`read_text`,
`read_bytes`, `write_text`, `write_bytes`, `exists`, `remove`,
`list_dir`, `create_dir`). La libreria standard non include un provider
in-memory predefinito, quindi i test forniscono la propria leggera
implementazione basata su mappa:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Associa la tua implementazione di test con `provide FileSystem = ... in { ... }`
in modo che i chiamanti tipizzati con `using [FileSystem]` leggano dalla
memoria anziché dal filesystem host.

## Vedi anche {#see-also}

- **[`stdlib/io`](/it/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` e `AsyncFile`.
- **[`stdlib/text`](/it/docs/stdlib/text)** — `Text.from_utf8`, iterazione
  sulle righe e helper di codifica.
- **[`stdlib/sys`](/it/docs/stdlib/sys)** — percorsi, ambiente e descrittori
  di file.
- **[Tutorial sullo strumento CLI](/it/docs/tutorials/cli-tool)** — un progetto
  che combina I/O su file con configurazione e reportistica.

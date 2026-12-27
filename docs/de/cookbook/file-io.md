---
title: Datei-I/O
description: Dateien lesen, schreiben, streamen, Metadaten prüfen und Verzeichnisse durchlaufen — synchron und asynchron.
locale: "de"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/de/docs/cookbook/file-io"
---

# Datei-I/O {#file-i-o}

Verum verteilt Dateioperationen auf zwei zusammengehörige Module unter
`core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` sowie
  Komfortfunktionen wie `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`,
  `write_bytes_async`) erwartet Pfade als `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) erwartet Pfade als `&Path`.

Die vollständige API-Referenz finden Sie unter [`stdlib/io`](/de/docs/stdlib/io).

## Schnellstart {#quick-start}

Schreiben Sie UTF-8-Text mit `core.io.file.write`, lesen Sie ihn mit `read_to_string` wieder ein,
überprüfen Sie den Inhalt und entfernen Sie die temporäre Datei über `core.io.fs.remove_file`:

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

## Eine Datei zeilenweise lesen {#read-a-file-line-by-line}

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

:::caution{title="Bekannte Einschränkung — BufReader.lines() unter AOT"}
Der Interpreter liest jede Zeile, während ein AOT-Binary beim Iterieren
über `reader.lines()` in der ersten Iteration innerhalb von
`BufReader.read_until` einen Fehler verursacht. Die zeilenorientierte
Iteration mit `BufReader.lines()` ist derzeit nur im Interpreter
verfügbar. `fs.read_to_string` gefolgt von `Text.lines()` funktioniert
auf beiden Stufen, und `reader.next_line()` umgeht den
Slice-Iterationspfad in `BufRead.read_until`.
:::

`BufReader.new(file)` umschließt den Reader standardmäßig mit einem
8-KiB-Puffer; reservieren Sie bei großen sequenziellen Arbeitslasten
einen größeren Puffer:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Die gesamte Datei auf einmal lesen {#read-the-whole-file-at-once}

Wenn eine Datei problemlos in den Arbeitsspeicher passt, verwenden Sie
die Einmal-Helfer in `core.io.fs` (mit `&Path`) oder `core.io.file`
(mit `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Bytes:
    let _bytes: List<Byte> = fs.read(path)?;

    // Text (validiert UTF-8 — gibt bei ungültiger Kodierung InvalidData zurück):
    let text: Text = fs.read_to_string(path)?;

    // Zeilen — sofort (eager) materialisiert:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Streamen Sie Dateien, die größer als der verfügbare Arbeitsspeicher sind,
in Chunks über `BufReader`, statt die gesamte Datei in den Speicher zu
laden.

## Eine Datei schreiben {#write-a-file}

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
    w.flush()?;                                         // explizit flushen
    Result.Ok(())
}
```

### Atomare Schreibvorgänge {#atomic-writes}

Ein Absturz zwischen `File.create` und `flush` hinterlässt eine
unvollständige Datei. Schreiben Sie kritische Daten in eine Nachbardatei,
führen Sie `flush` und `sync` auf den Datenträger aus und benennen Sie
sie an ihren Zielort um — POSIX garantiert, dass Umbenennungen innerhalb
desselben Dateisystems atomar sind:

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
        w.flush()?;                                     // Puffer -> File
        w.get_ref().sync_data()?;                       // File -> Datenträger
    }
    fs.rename(&tmp.as_path(), path)?;                   // atomar
    Result.Ok(())
}
```

`sync_data` weist das Betriebssystem an, Dateidaten auf dauerhaften
Speicher zu schreiben; ohne diesen Aufruf können Bytes nach der Rückkehr
von `flush` lediglich im Page-Cache des Betriebssystems verbleiben.

## An eine Datei anhängen {#append-to-a-file}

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

## Fallstrick — vergessenes `flush` {#pitfall-forgetting-to-flush}

Die `Drop`-Implementierung von `BufWriter` führt ein Best-Effort-Flush
aus und verwirft dabei jeden I/O-Fehler (`let _ = self.flush_buf()`).
Rufen Sie bei kritischen Schreibvorgängen stets `.flush()?` auf, bevor
der Writer den Geltungsbereich verlässt, damit Fehler weitergeleitet
werden:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // leitet Fehler weiter
    Result.Ok(())
}
```

## Kopieren, umbenennen, entfernen {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atomar innerhalb des Dateisystems
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // schlägt fehl, wenn nicht leer
    fs.remove_dir_all(dir)?;                            // rekursiv
    Result.Ok(())
}
```

## Ein Verzeichnis auflisten {#list-a-directory}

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

`read_dir` gibt einen Streaming-Iterator `ReadDir` zurück, statt eine
`List` zu materialisieren. Rufen Sie `entry.path()` für dessen `Path`,
`entry.file_name()` für `&Text`, `entry.file_type()` für `FileType` und
`entry.metadata()?` für `Metadata` auf.

### Rekursiver Durchlauf {#recursive-walk}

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

`DirEntry.file_type()` gibt `FileType` direkt zurück (kein `IoResult`).

## Dateimetadaten {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` liefern Unix-Sekunden als `Int`.
    // `permissions()` liefert `Permissions`; rufen Sie `.mode()` für die numerischen Modus-Bits auf.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Symbolische Links {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // Symlink erstellen
    let _meta = fs.symlink_metadata(link_path)?;        // folgt dem Link nicht
    fs.read_link(link_path)                             // gibt IoResult<PathBuf> zurück
}
```

## Berechtigungen {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Erzeugen Sie `Permissions` über `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Aktuellen Modus lesen, Ausführungsbits setzen und zurückschreiben:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Speicherabgebildete Dateien (Memory-Mapped Files) {#memory-mapped-files}

:::caution{title="Nicht verfügbar"}
`core.io` enthält kein Memory-Mapping-Modul (`core.io.mmap`, `Mmap` und
`MmapMut` existieren nicht). Um große Dateien zu durchsuchen, ohne sie
vollständig in den Speicher zu laden, lesen Sie Blöcke fester Größe über
`BufReader`:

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
        // Übergeben Sie ein Byte-Subslice `&mut chunk[..]` an `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Asynchrone I/O {#async-i-o}

`core.io.file` stellt `AsyncFile` als eigenen Handle-Typ bereit, ergänzt
um vier freie Einmal-Async-Funktionen (`read_to_string_async`,
`read_async`, `write_async`, `write_bytes_async`), die alle `&Text`
entgegennehmen:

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
    // `BufReader<R: Read>` umschließt ein `Read`-Handle wie `File` und
    // stellt `next_line_async()` bereit.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Ausführungsmodell für AsyncFile und next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) und `BufReader.next_line_async` umschließen synchrone
`File`-Operationen und werden auf dem Polling-Thread ausgeführt.
`AsyncFile` implementiert `Read` nicht; übergeben Sie daher `File` (oder
`FdReader`) an `BufReader.new`. Für plattformspezifisches
nicht-blockierendes I/O-Polling (`io_uring` unter Linux, `kqueue` unter
macOS, `IOCP` unter Windows) verwenden Sie `core.io.engine` direkt.
:::

Freie Einmal-Async-Funktionen in `core.io.file`:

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

## Fehlerbehandlung {#error-handling}

`IoError` ist ein Typalias für `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Prüfen Sie `e.kind()` gegen `core.io.IoErrorKind`:

| `IoErrorKind`-Variante | Typische Datei-I/O-Ursache |
|---|---|
| `NotFound` | Pfad existiert nicht (`ENOENT`). |
| `PermissionDenied` | Fehlendes Lese-, Schreib- oder Ausführungsrecht (`EACCES`). |
| `AlreadyExists` | `create_new(true)` auf einem vorhandenen Pfad (`EEXIST`). |
| `InvalidInput` | Ungültiger Pfad, ungültiges Flag oder Argument (`EINVAL`). |
| `InvalidData` | Ungültiges UTF-8 in `read_to_string` oder `next_line` angetroffen. |
| `Interrupted` | Ein Signal hat den Syscall unterbrochen (`EINTR`). |
| `UnexpectedEof` | Dateiende erreicht, bevor ein Lesevorgang abgeschlossen war. |
| `WriteZero` | Schreibaufruf mit null geschriebenen Bytes abgeschlossen. |
| `OutOfMemory` | Allokations- oder Kernel-Speichererschöpfung (`ENOMEM`). |
| `Unsupported` | Operation wird auf dem aktuellen Target nicht unterstützt. |
| `Other` | Nicht klassifizierter Betriebssystem- oder I/O-Fehler (prüfen Sie `e.message()`). |

`IoError` implementiert `Display`, sodass `f"{e}"` eine lesbare Diagnose
liefert. Siehe [language/error-handling](/de/docs/language/error-handling)
für Muster zur Fehlerweiterleitung.

## Testen mit einem virtuellen Dateisystem {#testing-with-a-virtual-filesystem}

`core.io.fs` und `core.io.file` rufen Dateisystem-Aufrufe des
Betriebssystems direkt auf. Wenn Sie in Unit-Tests den
Dateisystemzugriff isolieren möchten, ohne den Datenträger zu berühren,
programmieren Sie gegen den Standardkontext `FileSystem` in
`core.context.standard` (`read_text`, `read_bytes`, `write_text`,
`write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). Die
Standardbibliothek liefert keinen eingebauten In-Memory-Provider mit,
sodass Tests ihre eigene schlanke, Map-gestützte Implementierung
bereitstellen:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Binden Sie Ihre Testimplementierung mit `provide FileSystem = ... in { ... }`,
sodass Aufrufer mit `using [FileSystem]` aus dem Speicher statt vom
Host-Dateisystem lesen.

## Siehe auch {#see-also}

- **[`stdlib/io`](/de/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` und `AsyncFile`.
- **[`stdlib/text`](/de/docs/stdlib/text)** — `Text.from_utf8`,
  Zeileniteration und Kodierungshilfen.
- **[`stdlib/sys`](/de/docs/stdlib/sys)** — Pfade, Umgebung und
  Dateideskriptoren.
- **[CLI-Tool-Tutorial](/de/docs/tutorials/cli-tool)** — ein Projekt, das
  Datei-I/O mit Konfiguration und Berichterstattung verbindet.

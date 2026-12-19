---
title: Datei-I/O
description: Dateien lesen, schreiben, streamen und per Memory-Mapping abbilden — synchron und asynchron.
locale: "de"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/de/docs/cookbook/file-io"
---

# Datei-I/O {#file-i-o}

Jedes Rezept unten verwendet `core.io.fs` und setzt voraus, dass sich die
Funktion im Geltungsbereich von `using [FileSystem, IO]` befindet. Die
vollständige API finden Sie unter [`stdlib/io`](/de/docs/stdlib/io).

## Eine Datei zeilenweise lesen {#read-a-file-line-by-line}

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

> **Bekannte Einschränkung — diese Schleife stürzt unter AOT ab.** Der Interpreter gibt jede Zeile aus; das AOT-Binary liest
> die Datei korrekt und verursacht dann in `BufReader.read_until` bei der
> ersten Iteration einen Fehler, weil es den Element-WERT dereferenziert, wo
> es eine Referenz erwartet. Zeilenorientiertes Lesen ist bis zur Behebung
> nur im Interpreter verfügbar. `read_to_string` weiter unten ist auf
> beiden Stufen nicht betroffen, ebenso wenig `Text.lines()` auf einem
> bereits eingelesenen String — der Defekt liegt in der
> `BufReader`-Iteration, nicht in der Zeilentrennung.

`BufReader.new(file)` umschließt die Datei standardmäßig mit einem 8-KiB-Puffer;
bei sequenziellen Arbeitslasten, bei denen die Datei bekanntermaßen groß ist,
sollten Sie vorab einen größeren Puffer reservieren:

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## Die gesamte Datei auf einmal lesen {#read-the-whole-file-at-once}

Wenn die Datei problemlos in den Arbeitsspeicher passt (etwa unter 10 MiB)
und Sie den gesamten Inhalt benötigen, bevorzugen Sie die Einmal-APIs:

```verum
// Bytes:
let bytes: List<Byte> = fs.read(path)?;

// Text (validiert UTF-8 — schlägt bei ungültiger Kodierung fehl):
let text: Text = fs.read_to_string(path)?;

// Zeilen — sofort (eager) materialisiert:
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

Bei Dateien, die größer als der verfügbare Arbeitsspeicher sind, sollten Sie
**niemals** `read_to_string` verwenden — nutzen Sie stattdessen Streaming
über `BufReader` wie oben gezeigt.

## Eine Datei schreiben {#write-a-file}

```verum
fn write_summary(path: &Path, summary: &Summary) -> IoResult<()>
    using [FileSystem]
{
    let mut w = BufWriter.new(File.create(path)?);
    for record in &summary.records {
        w.write_all(record.to_text().as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // nicht vergessen!
    Result.Ok(())
}
```

### Atomare Schreibvorgänge {#atomic-writes}

Ein Absturz zwischen `File.create` und `flush` hinterlässt eine
unvollständige Datei. Schreiben Sie bei kritischen Daten in eine
Nachbardatei und **benennen** Sie diese anschließend um — POSIX garantiert,
dass Umbenennungen innerhalb eines Dateisystems atomar sind:

```verum
fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()>
    using [FileSystem]
{
    let tmp = path.with_extension("tmp");
    {
        let mut w = BufWriter.new(File.create(&tmp)?);
        w.write_all(contents)?;
        w.flush()?;                                     // Puffer -> File
        w.get_ref().sync_data()?;                       // File -> Datenträger
    }
    fs.rename(&tmp, path)?;                            // atomar
    Result.Ok(())
}
```

`sync_data` zwingt das Betriebssystem, die Daten auf einen dauerhaften
Speicher zu schreiben; ohne diesen Aufruf verbleiben die Daten nach der
Rückkehr von `flush` unter Umständen noch einige Zeit im Page-Cache.

## An eine Datei anhängen {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## Fallstrick — vergessenes `flush` {#pitfall-forgetting-to-flush}

`BufWriter`-Drops führen *zwar* ein Flush aus, **verschlucken aber den Fehler**.
Rufen Sie bei kritischen Schreibvorgängen `.flush()?` explizit auf, damit ein
Fehlschlag weitergeleitet wird:

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // leitet Fehler weiter
}  // Drop hier: stiller erneuter Flush-Versuch, jeder Fehler geht verloren
```

## Kopieren, umbenennen, entfernen {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // gibt kopierte Bytes zurück
fs.rename(old_path, new_path)?;                       // atomar innerhalb des Dateisystems
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // schlägt fehl, wenn nicht leer
fs.remove_dir_all(path)?;                             // rekursiv
```

## Ein Verzeichnis auflisten {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` gibt einen Streaming-Iterator zurück und materialisiert keine Liste.
Für vollständige Verzeichnislisten sammeln Sie die Einträge mit `.collect<List<_>>()`.

### Rekursiver Durchlauf {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## Dateimetadaten {#file-metadata}

:::note{title="Für `md.len()` musste früher `Metadata` im Geltungsbereich sein — heute nicht mehr"}

Dies ist behoben, und der Hinweis bleibt bestehen, weil der beschriebene
Workaround auf dieser Seite stand und Leser ihn möglicherweise noch
weiterverwenden.

Mit lediglich `mount core.io.fs;` — dem Import, mit dem diese Seite beginnt —
erreichte `md.len()` die Methode `Metadata.len` nicht. Der Typ des Empfängers
war an der Aufrufstelle nicht auflösbar, sodass der Aufruf zum eingebauten
Container-Längen-Opcode kompiliert wurde: Dieser lieferte **1** zurück, die
Anzahl der Felder von `Metadata` (`{ raw: FsMetadataRaw }`), ganz ohne
Fehlermeldung.

Auf einem neu gebauten Compiler geprüft, beide Schreibweisen, auf derselben
Datei:

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

Und nach dem Umschreiben der Testdatei auf drei Bytes liefern beide `size=3`,
sodass die Zahl der Datei folgt und nicht der Form des Records.

Die Regression ist durch
`vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr`
abgesichert, was beide Schreibweisen gegen eine zehn Byte große Datei prüft.
Zehn wurde bewusst gewählt: Bei einer ein Byte großen Testdatei wären das
richtige und das alte falsche Ergebnis identisch gewesen, und die Spezifikation
hätte in beiden Fällen bestanden.

Sie können den Typ im `mount` weiterhin angeben — das dokumentiert, was die
Datei verwendet —, aber es hängt nichts mehr davon ab.

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` liefern Sekunden als
// `Int` — es gibt kein `modified()`. `permissions()` liefert ein
// `Permissions`-Objekt, keine Zahl; fragen Sie also `mode()` ab, bevor
// Sie es oktal formatieren.
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## Symbolische Links {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // erstellen

let metadata = fs.symlink_metadata(path)?;           // folgt nicht dem Link
let target   = fs.read_link(path)?;                  // → Path
```

## Berechtigungen {#permissions}

```verum
// `Permissions` wird AUS einem Modus erstellt, nicht in einen verändert:
// die Oberfläche umfasst `from_mode`, `mode`, `readonly`, `set_readonly`.
// Es gibt weder `set_mode` darauf noch eine Hilfsfunktion `fs.set_mode`.
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// Aktuellen Modus lesen, ein Bit setzen, zurückschreiben:
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## Speicherabgebildete Dateien (Memory-Mapped Files) {#memory-mapped-files}

:::caution{title="Nicht verfügbar"}
Es gibt kein `core.io.mmap`. `core/io/` besteht aus `buffer`, `engine`,
`file`, `fs`, `mod`, `path`, `process`, `protocols` und `stdio` — das Modul,
das dieser Abschnitt früher zu importieren empfahl, hat nie existiert, und
ebenso wenig `Mmap` und `MmapMut`. Der einzige Mapping-Code im Quellbaum ist
`MmapPolicy` des SQLite-VFS, das lediglich eine Größe festlegt und nichts
im Speicher abbildet.

Bis eine Mapping-API verfügbar ist, lesen Sie große Dateien über `BufReader`
und eine Chunk-Schleife. Das kostet die `read`-Aufrufe, die ein Mapping
eingespart hätte, funktioniert aber heute schon:

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // `&mut chunk[..]`, nicht `&mut chunk` — `read` erwartet ein Slice,
        // und das bloße Array koerziert zu einem leeren Slice.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## Asynchrone I/O {#async-i-o}

Für Server mit hohem Durchsatz verwenden Sie die asynchronen Varianten:

Die asynchrone Oberfläche ist ein EIGENER TYP — `AsyncFile` — und besteht
nicht aus an `File` angehängten `_async`-Methoden:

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

`AsyncFile.open` / `.create` / `.open_with_options` planen den Syscall auf
dem IO-Pool ein; die Instanzmethoden `.read`, `.write`, `.read_to_end`,
`.read_to_string`, `.write_all`, `.flush`, `.sync_all` und `.seek` sind
allesamt `async` und geben die Kontrolle ab, solange keine Daten bereitstehen.
Für eine ganze Datei in einem Aufruf gibt es vier freie Funktionen, die den
Handle vollständig umgehen:

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

Es gibt kein `File.open_async` — das synchrone `File` hat `open` / `create` /
`create_new` / `options` und nichts Asynchrones — und das asynchrone Öffnen
erwartet einen `&Text` statt eines `&Path`.

## Fehlerbehandlung {#error-handling}

Häufige `IoError`-Varianten bei Datei-I/O:

| Variante                | Ursache                                                      |
|-------------------------|--------------------------------------------------------------|
| `NotFound`              | Pfad existiert nicht.                                        |
| `PermissionDenied`      | Fehlendes Lese-, Schreib- oder Ausführungsrecht.             |
| `AlreadyExists`         | `File.create` mit `create_new(true)` auf vorhandenem Pfad.   |
| `InvalidData`           | UTF-8-Prüfung in `read_to_string` fehlgeschlagen.            |
| `IsADirectory`          | `File.open` auf einem Verzeichnis.                           |
| `NotADirectory`         | Verzeichnis-Syscall auf einer Datei.                         |
| `StorageFull`           | Kein Speicherplatz mehr auf dem Gerät.                       |
| `QuotaExceeded`         | Benutzerkontingent erschöpft.                                |
| `InvalidFilename`       | Ungültige Bytefolge im Pfad.                                 |
| `Interrupted`           | Ein Signal hat den Syscall unterbrochen.                     |

`IoError` implementiert `Display`, sodass `f"{e}"` eine lesbare Meldung liefert.
Siehe [language/error-handling](/de/docs/language/error-handling) für die
vollständige Fehlerhierarchie.

## Testen mit einem virtuellen Dateisystem {#testing-with-a-virtual-filesystem}

Der Mock `MemoryFs` ersetzt den echten `FileSystem`-Kontext in Tests:

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## Siehe auch {#see-also}

- **[`stdlib/io`](/de/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  asynchrone Datei-Handles, mmap.
- **[`stdlib/text`](/de/docs/stdlib/text)** — `Text.from_utf8`, Zeileniteration,
  Kodierungshilfen.
- **[`stdlib/sys`](/de/docs/stdlib/sys)** — Pfade, Umgebung,
  Dateideskriptoren.
- **[CLI-Tool-Tutorial](/de/docs/tutorials/cli-tool)** — ein Projekt, das
  Datei-I/O mit Konfiguration und Berichterstattung verbindet.

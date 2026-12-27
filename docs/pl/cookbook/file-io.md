---
title: Operacje wejścia/wyjścia na plikach
description: Odczyt, zapis, strumieniowanie, inspekcja metadanych i przechodzenie drzewa katalogów — synchronicznie i asynchronicznie.
locale: "pl"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/pl/docs/cookbook/file-io"
---

# Operacje wejścia/wyjścia na plikach {#file-i-o}

Verum dzieli operacje plikowe między dwa współpracujące moduły w przestrzeni `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` oraz funkcje pomocnicze, takie jak `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async`) przyjmuje ścieżki jako `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`, `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`, `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`, `read_link`, `set_permissions`) przyjmuje ścieżki jako `&Path`.

Pełną dokumentację API znajdziesz w [`stdlib/io`](/pl/docs/stdlib/io).

## Szybki start {#quick-start}

Zapisz tekst UTF-8 za pomocą `core.io.file.write`, odczytaj go z powrotem przy użyciu
`read_to_string`, zweryfikuj zawartość i usuń plik tymczasowy przez `core.io.fs.remove_file`:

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

## Odczyt pliku wiersz po wierszu {#read-a-file-line-by-line}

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

:::caution{title="Znane ograniczenie — BufReader.lines() w kompilacji AOT"}
Interpreter odczytuje każdy wiersz, natomiast plik binarny AOT ulega awarii wewnątrz `BufReader.read_until` w pierwszej iteracji pętli po `reader.lines()`. Wierszowa iteracja `BufReader.lines()` działa obecnie wyłącznie w trybie interpretera. Wywołanie `fs.read_to_string` połączone z `Text.lines()` działa na obu poziomach wykonania, a `reader.next_line()` omija ścieżkę iteracji po wycinkach w `BufRead.read_until`.
:::

`BufReader.new(file)` domyślnie otacza strumień wejściowy buforem o rozmiarze 8 KiB; przy dużych obciążeniach sekwencyjnych zaalokuj większy bufor:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Odczyt całego pliku naraz {#read-the-whole-file-at-once}

Gdy plik bez problemu mieści się w pamięci, użyj jednorazowych funkcji pomocniczych z `core.io.fs` (przyjmujących `&Path`) lub `core.io.file` (przyjmujących `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Bajty:
    let _bytes: List<Byte> = fs.read(path)?;

    // Tekst (waliduje UTF-8 — zwraca InvalidData w razie błędu):
    let text: Text = fs.read_to_string(path)?;

    // Wiersze — zmaterializowane zachłannie:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

W przypadku plików większych niż dostępna pamięć strumieniuj fragmenty przez `BufReader`, zamiast wczytywać cały plik do pamięci.

## Zapis pliku {#write-a-file}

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
    w.flush()?;                                         // jawne opróżnienie bufora
    Result.Ok(())
}
```

### Zapis atomowy {#atomic-writes}

Awaria pomiędzy `File.create` a `flush` pozostawia częściowo zapisany plik. W przypadku krytycznych danych zapisz je do pliku sąsiedniego, opróżnij bufory, zsynchronizuj dane z dyskiem i zmień nazwę na docelową — POSIX gwarantuje atomowość operacji `rename` w obrębie tego samego systemu plików:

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
        w.flush()?;                                     // bufor -> File
        w.get_ref().sync_data()?;                       // File -> dysk
    }
    fs.rename(&tmp.as_path(), path)?;                   // operacja atomowa
    Result.Ok(())
}
```

`sync_data` zleca systemowi operacyjnemu zrzucenie danych pliku na pamięć trwałą; bez tego wywołania bajty mogą po powrocie z `flush` nadal znajdować się wyłącznie w buforze stron systemu operacyjnego.

## Dopisywanie do pliku {#append-to-a-file}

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

## Pułapka — zapomnienie o `flush` {#pitfall-forgetting-to-flush}

Implementacja `Drop` dla `BufWriter` podejmuje próbę opróżnienia bufora, ale ignoruje błędy I/O (`let _ = self.flush_buf()`). Przy ważnych zapisach zawsze wywołuj `.flush()?` przed wyjściem obiektu poza zakres, aby błędy mogły zostać obsłużone:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propaguje błędy
    Result.Ok(())
}
```

## Kopiowanie, zmiana nazwy, usuwanie {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atomowe w ramach systemu plików
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // błąd, jeśli katalog nie jest pusty
    fs.remove_dir_all(dir)?;                            // rekurencyjnie
    Result.Ok(())
}
```

## Listowanie zawartości katalogu {#list-a-directory}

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

`read_dir` zwraca strumieniowy iterator `ReadDir`, zamiast materializować listę `List`. Wywołaj `entry.path()`, aby uzyskać `Path`, `entry.file_name()` dla `&Text`, `entry.file_type()` dla `FileType` oraz `entry.metadata()?` dla `Metadata`.

### Przechodzenie rekurencyjne {#recursive-walk}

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

`DirEntry.file_type()` zwraca `FileType` bezpośrednio (a nie `IoResult`).

## Metadane pliku {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` zwracają sekundy Uniksa jako `Int`.
    // `permissions()` zwraca `Permissions`; wywołaj `.mode()`, aby uzyskać bity trybu.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Dowiązania symboliczne {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // utworzenie dowiązania symbolicznego
    let _meta = fs.symlink_metadata(link_path)?;        // nie podąża za dowiązaniem
    fs.read_link(link_path)                             // zwraca IoResult<PathBuf>
}
```

## Uprawnienia {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Utwórz `Permissions` za pomocą `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Odczytaj bieżący tryb, ustaw bity wykonywalności i zapisz z powrotem:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Pliki odwzorowane w pamięci {#memory-mapped-files}

:::caution{title="Niedostępne"}
`core.io` nie zawiera modułu odwzorowania pamięci (`core.io.mmap`, `Mmap` oraz `MmapMut` nie istnieją). Aby skanować duże pliki bez wczytywania ich w całości, odczytuj bloki o stałym rozmiarze przez `BufReader`:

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
        // Przekaż wycinek bajtów `&mut chunk[..]` do `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## Asynchroniczne I/O {#async-i-o}

Moduł `core.io.file` udostępnia dedykowany typ uchwytu `AsyncFile` oraz cztery jednorazowe asynchroniczne funkcje wolnostojące (`read_to_string_async`, `read_async`, `write_async`, `write_bytes_async`), z których wszystkie przyjmują `&Text`:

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
    // `BufReader<R: Read>` otacza uchwyt `Read`, taki jak `File`,
    // i udostępnia `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Model wykonania dla AsyncFile i next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`, `read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`, `seek`) oraz `BufReader.next_line_async` opakowują synchroniczne operacje `File` i wykonują się w wątku odpytującym (polling thread). `AsyncFile` nie implementuje `Read`, więc do `BufReader.new` przekazuj `File` (lub `FdReader`). Aby korzystać z nieblokującego odpytywania I/O zapewnianego przez platformę (`io_uring` w Linuksie, `kqueue` w macOS, `IOCP` w Windows), użyj bezpośrednio `core.io.engine`.
:::

Jednorazowe asynchroniczne funkcje wolnostojące w `core.io.file`:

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

## Obsługa błędów {#error-handling}

`IoError` jest aliasem typu dla `StreamError { kind: IoErrorKind, message: Maybe<Text> }`. Porównaj wynik `e.kind()` z wariantami `core.io.IoErrorKind`:

| Wariant `IoErrorKind` | Typowa przyczyna błędu I/O pliku |
|---|---|
| `NotFound` | Ścieżka nie istnieje (`ENOENT`). |
| `PermissionDenied` | Brak uprawnień do odczytu, zapisu lub wykonania (`EACCES`). |
| `AlreadyExists` | Wywołanie `create_new(true)` dla istniejącej ścieżki (`EEXIST`). |
| `InvalidInput` | Nieprawidłowa ścieżka, flaga lub argument (`EINVAL`). |
| `InvalidData` | Napotkano nieprawidłowy ciąg UTF-8 w `read_to_string` lub `next_line`. |
| `Interrupted` | Sygnał przerwał wywołanie systemowe (`EINTR`). |
| `UnexpectedEof` | Osiągnięto koniec pliku przed zakończeniem odczytu. |
| `WriteZero` | Wywołanie zapisu zakończyło się z zerową liczbą zapisanych bajtów. |
| `OutOfMemory` | Wyczerpanie pamięci alokatora lub jądra systemu (`ENOMEM`). |
| `Unsupported` | Operacja nie jest obsługiwana na bieżącej platformie docelowej. |
| `Other` | Niesklasyfikowany błąd systemu operacyjnego lub I/O (sprawdź `e.message()`). |

`IoError` implementuje `Display`, więc `f"{e}"` generuje czytelny komunikat diagnostyczny. Wzorce propagacji błędów opisano w sekcji [language/error-handling](/pl/docs/language/error-handling).

## Testowanie z wirtualnym systemem plików {#testing-with-a-virtual-filesystem}

`core.io.fs` oraz `core.io.file` wywołują bezpośrednio funkcje systemu plików OS. Gdy w testach jednostkowych chcesz odizolować dostęp do systemu plików bez dotykania dysku, programuj wobec standardowego kontekstu `FileSystem` z `core.context.standard` (`read_text`, `read_bytes`, `write_text`, `write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). Biblioteka standardowa nie dostarcza wbudowanego dostawcy w pamięci, więc testy implementują własną lekką wersję opartą na mapie:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Powiąż swoją implementację testową za pomocą `provide FileSystem = ... in { ... }`, aby wywołujący z deklaracją `using [FileSystem]` czytali z pamięci zamiast z systemu plików hosta.

## Zobacz też {#see-also}

- **[`stdlib/io`](/pl/docs/stdlib/io)** — `Read`, `Write`, `BufRead`, `BufReader`, `BufWriter` oraz `AsyncFile`.
- **[`stdlib/text`](/pl/docs/stdlib/text)** — `Text.from_utf8`, iteracja po wierszach i narzędzia kodowania.
- **[`stdlib/sys`](/pl/docs/stdlib/sys)** — ścieżki, środowisko i deskryptory plików.
- **[Samouczek narzędzia CLI](/pl/docs/tutorials/cli-tool)** — projekt łączący operacje plikowe z konfiguracją i raportowaniem.

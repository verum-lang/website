---
sidebar_position: 1
title: io
description: "Pliki, ścieżki, standardowe strumienie, procesy, protokoły Read/Write oraz buforowane wejście/wyjście."
status: partial
status_detail: "Zgodność w interpreterze obejmuje ścieżki czysto danych oraz konstrukcji w podmodułach wejścia/wyjścia. Operacje odczytu, zapisu i pozycjonowania na typach Reader, Writer, Cursor i File pozostają ograniczone przez dyspozycję metod zależną od zakresu dyrektywy mount. Rzeczywiste operacje wejścia/wyjścia oraz uruchamianie procesów wymagają osobnego pokrycia testami z dedykowanym środowiskiem."
status_defects:
  - area: "protokoły (io.protocols)"
    summary: "Domyślna dyspozycja adapterów Read/Write oraz testy regresyjne aliasu Cursor przechodzą w interpreterze; natywny parytet Poziomu 1 oczekuje na pełną weryfikację"
  - area: "pliki (io.file)"
    summary: "Wywołania systemowe File dla Windows wiążą wrappery kernel32/common na poziomie źródła; natywne wykonanie w czasie uruchomienia na runnerach Windows pozostaje niezweryfikowane"
  - area: "system plików (io.fs)"
    summary: "Typ FileType udostępnia 4 warianty (File, Dir, Symlink, Unknown) zamiast wszystkich specjalnych typów plików POSIX"
  - area: "procesy (io.process)"
    summary: "Metody Command.{spawn,output,status} zwracają Result<_, Text> zamiast IoResult<T>; metoda Output.stdout zwraca Text zamiast surowych bajtów"
  - area: "silnik wejścia/wyjścia (io.engine)"
    summary: "Asynchroniczne odpytywanie wejścia/wyjścia przez IoEngine.poll pozostaje częściowe na poszczególnych platformach"
locale: "pl"
canonicalId: "stdlib/io"
canonicalSha256: "010932121a8f5561"
slug: "/pl/docs/stdlib/io"
---

# `core.io` — Pliki, ścieżki, strumienie, procesy {#core-io-files-paths-streams-processes}

Operacje wejścia/wyjścia na plikach, manipulacja ścieżkami, standardowe
strumienie, procesy potomne, buforowane strumienie oraz rodzina protokołów
`Read`/`Write`/`Seek`/`BufRead`. `core.io` znajduje się w **Ring 2 (`data`)**;
asynchroniczne protokoły wejścia/wyjścia (`AsyncRead`, `AsyncWrite`,
`AsyncBufRead`) znajdują się w [`core.async.io_protocols`](/pl/docs/stdlib/async)
(Ring 3).

### Preludium (`core.io.prelude`) {#prelude-core-io-prelude}

```verum
mount core.io.prelude.*;
```

`core.io.prelude` reeksportuje:

- **Błędy:** `IoError`, `IoResult`
- **Protokoły synchroniczne:** `Read`, `Write`, `BufRead` (`AsyncRead` oraz `AsyncWrite` znajdują się w `core.async.io_protocols`, a nie w `core.io.prelude`)
- **Typy:** `File`, `BufReader`, `BufWriter`, `Path`, `PathBuf`
- **Funkcje:** `print`, `println`, `eprint`, `eprintln`, `read_to_string`, `read_line`, `exists`, `is_file`, `is_dir` oraz (w systemach Linux, macOS i Windows) `read_dir`

Na poziomie modułu zbiorczego `core.io` funkcja `core.io.copy` jest pomocnikiem
kopiowania strumieni z `core.io.buffer` (do kopiowania między plikami użyj
`core.io.fs.copy`), a `Cursor<T>` jest reeksportowany z `core.io.buffer`.

## Wybór abstrakcji wejścia/wyjścia {#choosing-an-io-abstraction}

| Potrzeba | Użyj | Główna powierzchnia |
| --- | --- | --- |
| Generyczne strumienie bajtów lub wierszy oraz ustrukturyzowana klasyfikacja błędów wejścia/wyjścia | `core.io.protocols` | `Read`, `Write`, `Seek`, `BufRead`, `StreamError`, `IoErrorKind`, `SeekFrom`, `IoResult<T>` |
| Otwieranie, tworzenie, odczyt lub zapis plików systemu operacyjnego z jawnymi flagami | `core.io.file` | `File`, `OpenOptions`, `read_to_string`, `write`, `write_bytes`, `O_*` |
| Redukcja narzutu wywołań systemowych lub pozycjonowanie w buforach bajtów w pamięci | `core.io.buffer` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (`Cursor<T>`), `copy` |
| Manipulacja ścieżkami, przechodzenie katalogów oraz inspekcja uprawnień i metadanych | `core.io.path`, `core.io.fs` | `Path`, `PathBuf`, `read_dir`, `walk_dir`, `metadata`, `Permissions`, `FileType` |
| Standardowe strumienie konsoli lub uruchamianie zewnętrznych procesów potomnych systemu operacyjnego | `core.io.stdio`, `core.io.process` | `stdin`/`stdout`/`stderr`, `print`/`println`, `Command`, `Child`, `Stdio`, `ExitStatus`, `Output` |
| Nieblokujące strumienie asynchroniczne lub multipleksowanie zdarzeń platformowych (kqueue / epoll / IOCP) | [`core.async.io_protocols`](/pl/docs/stdlib/async), `core.io.engine` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`, `IoEngine`, `IoEvent` |

## Szybki start {#quick-start}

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

## Typowe receptury I/O {#common-io-recipes}

| Zadanie | API | Moduł |
|---|---|---|
| Odczyt lub zapis całego pliku | `read_to_string`, `write`, `File.options()` | `core.io.file` / `core.io.prelude` |
| Buforowanie powtarzanych małych odczytów/zapisów | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>` | `core.io.buffer` |
| Bufor bajtowy w pamięci z pozycjonowaniem | `BufferCursor<T>` (alias `Cursor<T>`) | `core.io.buffer` |
| Budowanie i inspekcja ścieżek systemu plików | `Path`, `PathBuf`, `.push()`, `.file_name()`, `.extension()` | `core.io.path` |
| Przechodzenie katalogów i inspekcja metadanych | `read_dir`, `walk_dir`, `metadata`, `exists` | `core.io.fs` |
| Uruchamianie procesu potomnego | `Command`, `Stdio`, `ExitStatus`, `Output` | `core.io.process` |
| Nieblokujące asynchroniczne strumienie I/O | `AsyncRead`, `AsyncWrite`, `AsyncBufRead` | `core.async.io_protocols` |

## Status podmodułów {#submodule-status}

| Moduł | Status | Zestaw testów zgodności |
|---|---|---|
| `protocols.vr` | **częściowy** | [core-tests/io/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/protocols) — `IoErrorKind` (20 wariantów), `StreamError`, `SeekFrom`, mapowanie POSIX errno oraz `IoResult` są pokryte; niektóre dyspozycje metod protokołów pozostają ograniczone przez przesłanianie nazw prostych. |
| `buffer.vr` | **częściowy** | [core-tests/io/buffer](https://github.com/verum-lang/verum/tree/main/core-tests/io/buffer) — stałe pojemności buforów (`DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64`) oraz konstrukcja `FdReader`, `BufferCursor` (`Cursor<T>`), `BufReader`, `BufWriter`. |
| `path.vr` | **częściowy** | [core-tests/io/path](https://github.com/verum-lang/verum/tree/main/core-tests/io/path) — niemodyfikowalny interfejs `Path` (`parent`, `file_name`, `file_stem`, `extension`, `starts_with`, `ends_with`, `strip_prefix`), warianty `Component` oraz konstrukcja i mutacja `push` dla `PathBuf`. |
| `stdio.vr` | **częściowy** | [core-tests/io/stdio](https://github.com/verum-lang/verum/tree/main/core-tests/io/stdio) — funkcje fabrykujące (`stdin`/`stdout`/`stderr`), wrappery blokad oraz `print`/`println`/`eprint`/`eprintln`; wrappery blokad działają jako uchwyty znacznikowe bez wzajemnego wykluczania. |
| `file.vr` | **częściowy** | [core-tests/io/file](https://github.com/verum-lang/verum/tree/main/core-tests/io/file) — stałe `O_*`, płynny konstruktor `OpenOptions`, fabryka `File.options` oraz wieloplatformowe powiązania wywołań systemowych Linux/macOS/Windows (testy uruchomieniowe działają obecnie na hostach POSIX). |
| `fs.vr` | **częściowy** | [core-tests/io/fs](https://github.com/verum-lang/verum/tree/main/core-tests/io/fs) — `FileType` (4 warianty), konwersja trybów `Permissions` w obie strony oraz operacje na katalogach, metadanych i `ReadDir` dla systemów POSIX oraz Windows. |
| `process.vr` | **częściowy** | [core-tests/io/process](https://github.com/verum-lang/verum/tree/main/core-tests/io/process) — `Stdio` (3 warianty), `ExitStatus` oparty na kodowaniu POSIX `waitpid` oraz płynny konstruktor `Command`. |
| `core.async.io_protocols` | **częściowy** | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — konstrukcja obiektów future do odczytu, zapisu i opróżniania bufora, a także odpytywanie własnościowego `WriteFuture<W>.await` dla stanu oczekiwania, postępu częściowego, pustych buforów, `WriteZero` oraz błędów wejścia/wyjścia. |
| `engine.vr` | **częściowy** | [core-tests/io/engine](https://github.com/verum-lang/verum/tree/main/core-tests/io/engine) — stałe pojemności oraz prawa flag `Read`/`Write`/`ReadWrite` typu `IoEvent`. |
| `mod.vr` | **częściowy** | [core-tests/io/mod](https://github.com/verum-lang/verum/tree/main/core-tests/io/mod) — alias `IoError` dla `StreamError` oraz osiągalność `IoErrorKind` / `SeekFrom` / `IoResult` / `print` przez `core.io.*`. |

| Plik źródłowy | Zawartość |
|---|---|
| `protocols.vr` | Protokoły `Read`, `Write`, `Seek`, `BufRead`; `StreamError`, `IoErrorKind` (20 wariantów), `IoResult<T>`, `SeekFrom`; `EmptyReader`, `ByteRepeat`, `Sink`, `Chain`, `Take`; `BytesIter`, `LinesIter`, `SplitIter` |
| `core/async/io_protocols.vr` | `AsyncRead`, `AsyncWrite`, `AsyncBufRead`; `ReadFuture<R>`, `WriteFuture<W>`, `FlushFuture<W>`; `read_async`, `write_async`, `flush_async` |
| `file.vr` | `File`, `OpenOptions`, `AsyncFile`, `AsyncBufReader`, `BufReader`, `BufWriter`; `O_RDONLY`/`O_WRONLY`/`O_RDWR`/`O_CREAT`/`O_EXCL`/`O_TRUNC`/`O_APPEND`; `read`, `read_to_string`, `write`, `write_bytes`, `read_async`, `read_to_string_async`, `write_async`, `write_bytes_async` |
| `stdio.vr` | `Stdin`, `Stdout`, `Stderr` (oraz blokady); `print`/`println`/`eprint`/`eprintln`; `read_line`, `read_int`, `read_float` |
| `path.vr` | `Path`, `PathBuf`, `Component` (5 wariantów: Prefix, RootDir, CurDir, ParentDir, Normal); `MAIN_SEPARATOR`; `normalize`, `join`, `file_name`, `file_stem`, `extension`, `parent` |
| `fs.vr` | `Metadata`, `FileType` (4 warianty: File, Dir, Symlink, Unknown), `DirEntry`, `ReadDir`, `WalkDir`, `Permissions`; operacje na systemie plików (metadata/exists/is_file/is_dir/is_symlink/create_dir/remove_dir/read_dir/rename/copy/canonicalize/temp_dir/current_dir/walk_dir) |
| `buffer.vr` | `BufReader<R>`, `BufWriter<W>`, `LineWriter<W>`, `BufferCursor<T>` (alias `Cursor<T>`), `FdReader`; `IntoInnerError<W>`; `copy`, `read_all`; `DEFAULT_BUF_CAPACITY=8192`, `MIN_BUF_CAPACITY=64` |
| `process.vr` | `Command`, `Child`, `ExitStatus`, `Output`, `Stdio` (3 warianty: Inherit, Piped, Null); `run` |
| `engine.vr` | `IoEngine`, `IoEvent`, `Socket`, `AsyncSocket`; `IO_ENGINE_DEFAULT_CAPACITY=256`, `IO_ENGINE_MAX_CAPACITY=65536`, `IO_ENGINE_MAX_POLL_EVENTS=4096`; multiplekser specyficzny dla platformy (kqueue / epoll / IOCP) |

---

## Typy błędów {#error-types}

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
    | Other;             // wariant ogólny (przenosi opcjonalne pole message)

type IoResult<T> is Result<T, StreamError>;

// Publiczny alias: IoError == StreamError. Obie nazwy przyjmują tę samą wartość.
type IoError is StreamError;
```

### Konstruktory {#constructors}

```verum
StreamError.new(kind: IoErrorKind) -> StreamError
StreamError.with_message(kind: IoErrorKind, msg: Text) -> StreamError
StreamError.Other(msg: Text) -> StreamError                  // = with_message(Other, msg)
StreamError.from_raw_os_error(code: Int) -> StreamError      // ustalone kody zgodne z POSIX
StreamError.from_errno(errno: Int) -> StreamError            // alias dla from_raw_os_error
StreamError.from_os(err: OSError) -> StreamError             // z błędu systemu operacyjnego platformy
```

### Akcesory {#accessors}

```verum
e.kind() -> IoErrorKind
e.message() -> Maybe<&Text>
```

### Tabela kodów errno stabilnych w POSIX {#posix-stable-errno-table}

Poniższe kody generują identyczny wariant `IoErrorKind` na każdej platformie:

| errno | kod | kind |
|---|---|---|
| ENOENT | 2 | NotFound |
| EINTR | 4 | Interrupted |
| ENOMEM | 12 | OutOfMemory |
| EACCES | 13 | PermissionDenied |
| EEXIST | 17 | AlreadyExists |
| EINVAL | 22 | InvalidInput |
| EPIPE | 32 | BrokenPipe |

Kody spoza tej tabeli są kierowane przez funkcję `io_error_kind_from_os_code`,
która jest bramkowana atrybutem `@cfg` dla każdej platformy — Linux i macOS
nakładają się na siebie w numerycznie sprzeczny sposób (np. Linux `EAGAIN=11`
koliduje z macOS `EDEADLK=11`), więc pojedyncza wspólna tabela prowadziłaby
do cichego błędnego klasyfikowania. Zobacz
[`core/io/protocols.vr:127-213`](https://github.com/verum-lang/verum/blob/main/core/io/protocols.vr#L127-L213),
aby zapoznać się z pełnym dyspozytorem per platforma.

---

## Protokoły Read / Write / Seek / BufRead {#read-write-seek-bufread-protocols}

### `Read` {#read}

```verum
type Read is protocol {
    fn read(&mut self, @noescape buf: &mut [Byte]) -> IoResult<Int>;
    fn read_exact(&mut self, @noescape buf: &mut [Byte]) -> IoResult<()>;        // domyślna
    fn read_to_end(&mut self, @noescape buf: &mut List<Byte>) -> IoResult<Int>;  // domyślna; ponawia EINTR
    fn read_to_string(&mut self, @noescape out: &mut Text) -> IoResult<Int>;     // domyślna
    fn bytes(self) -> BytesIter<Self>;
    fn chain<R: Read>(self, next: R) -> Chain<Self, R>;
    fn take(self, limit: Int) -> Take<Self>;
}
```

Czytnik połączony (`Chain`) jest właścicielem obu czytników wejściowych.
Odczyt do pustego bufora docelowego zwraca zero bez wywoływania żadnego
z czytników. Jeśli pierwszy czytnik zwróci błąd, kolejny niepusty odczyt
ponawia próbę na nim. Gdy ten czytnik zwróci zero dla niepustego celu,
wszystkie kolejne dane pochodzą z drugiego czytnika.

### `Write` {#write}

```verum
type Write is protocol {
    fn write(@noescape &mut self, @noescape buf: &[Byte]) -> IoResult<Int>;
    fn flush(@noescape &mut self) -> IoResult<()>;
    fn write_all(&mut self, @noescape buf: &[Byte]) -> IoResult<()>;            // domyślna; ponawia EINTR
    fn write_fmt(&mut self, @noescape s: &Text) -> IoResult<()>;                // domyślna
}
```

Obiekt zapisujący może aktualizować swój własny stan podczas `write` lub
`flush`. Pożyczenie obiektu zapisującego kończy się po powrocie z metody.
Implementacja buforująca staje się właścicielem bajtów, których potrzebuje
po zakończeniu wywołania.

### `Seek` {#seek}

```verum
type Seek is protocol {
    fn seek(&mut self, pos: SeekFrom) -> IoResult<Int>;
    fn stream_position(&mut self) -> IoResult<Int>;                   // domyślna
    fn rewind(&mut self) -> IoResult<()>;                             // domyślna
    fn stream_len(&mut self) -> IoResult<Int>;                        // domyślna
}

type SeekFrom is Start(Int) | End(Int) | Current(Int);
```

### `BufRead` {#bufread}

```verum
type BufRead is protocol extends Read {
    fn fill_buf(&mut self) -> IoResult<&[Byte]>;
    fn consume(&mut self, amt: Int);
    fn has_data_left(&mut self) -> IoResult<Bool>;                    // domyślna
    fn read_until(&mut self, delim: Byte, @noescape buf: &mut List<Byte>) -> IoResult<Int>;
    fn read_line(&mut self, @noescape buf: &mut Text) -> IoResult<Int>;
    fn lines(self) -> LinesIter<Self>;
    fn split(self, delim: Byte) -> SplitIter<Self>;
}
```

`read_until` dopisuje bajty do dostarczonej listy i dołącza pierwszy
napotkany separator. Zwraca liczbę dopisanych bajtów. Wszelkie bajty
występujące po separatorze pozostają dostępne dla kolejnego odczytu. Na
końcu wejścia zwraca zero, gdy nie dopisała żadnych bajtów.

### Warianty asynchroniczne {#async-variants}

```verum
// core/async/io_protocols.vr — te protokoły są oparte na ODPYTYWANIU (POLL).
// To je się IMPLEMENTUJE, a żadna z ich metod nie jest funkcją `async fn`.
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

Użyj `read_async(reader, input)`, `write_async(writer, bytes)` oraz
`flush_async(writer)`, aby utworzyć obiekty future. Oczekiwanie na
`write_async(writer, bytes)` zwraca całkowitą liczbę bajtów lub błąd
wejścia/wyjścia obiektu zapisującego.

Każde wywołanie `poll_write` przekazuje obiektowi zapisującemu własnościową
listę zawierającą niezapisane bajty. Obiekt zapisujący może zachować tę
listę. Gdy zwraca `Poll.Pending`, raportuje zerowy postęp. Kolejne
odpytanie ponawia to samo okno. Gdy obiekt zapisujący zgłosi dodatni
licznik częściowy, future wybudza zadanie i przy następnym odpytaniu
wysyła pozostały sufiks. Puste wejście kończy się wynikiem zero. Dla
niepustego wejścia zerowy licznik daje `WriteZero`. Licznik ujemny lub
większy niż oferowane okno daje `InvalidData`.

Oczekiwanie na własnościowy `WriteFuture<W>` — taki jak `WriteFuture<TcpStream>.await` —
rozstrzyga jego wynik `IoResult<Int>` bezpośrednio poprzez generyczne i
przemianowane aliasy typów podczas kompilacji względem wbudowanego
archiwum biblioteki standardowej. Obiekty future, które pożyczają lokalny
strumień lub bufor zamiast posiadać swój obiekt zapisujący i bufor na
własność, są odrzucane przez kontrolę pożyczeń (`E312`).

:::caution{title="Nazwy metod pomocniczych znajdują się na typach konkretnych, a nie na protokołach"}

`AsyncRead`, `AsyncWrite` i `AsyncBufRead` to protokoły oparte na odpytywaniu;
metody `read_to_end_async`, `write_all_async`, `shutdown_async`,
`read_line_async`, `lines_async` oraz `AsyncLines` nie istnieją w tych
protokołach. Asynchroniczne metody pomocnicze znajdują się na typach konkretnych:

| Operacja | Metoda | Typ |
|---|---|---|
| Asynchroniczny odczyt kolejnego wiersza | `next_line_async()` → `IoResult<Maybe<Text>>` | `BufReader<FdReader>` |
| Asynchroniczny odczyt pozostałych bajtów | `read_to_end(&mut List<Byte>)` | `AsyncFile` |
| Asynchroniczny zapis wszystkich bajtów | `write_all(&[Byte])` | `AsyncFile` |
| Asynchroniczny odczyt pozostałego tekstu UTF-8 | `read_to_string(&mut Text)` | `AsyncFile` |

`next_line_async()` zwraca `Maybe<Text>`, gdzie `Maybe.None` sygnalizuje
EOF, zamiast liczby bajtów, w której `0` oznacza EOF. Napisz jawną pętlę,
aby iterować po wierszach asynchronicznie.

`AsyncFile` oraz `BufReader<FdReader>.next_line_async` wykonują synchroniczne
operacje plikowe w wątku odpytującym („sync-under-async”).

:::

`AsyncFile` opakowuje synchroniczne operacje `File` w wątku odpytującym;
bezpośrednie kierowanie gotowości `io_uring` / `kqueue` / IOCP przez
`core.io.engine.IoEngine.poll` pozostaje częściowe.

---

## Operacje na plikach {#file-operations}

### Otwieranie {#opening}

```verum
File.open(path: &Text) -> IoResult<File>            // tylko do odczytu
File.create(path: &Text) -> IoResult<File>          // przytnij/utwórz do zapisu
File.create_new(path: &Text) -> IoResult<File>      // błąd, jeśli istnieje

OpenOptions.new()
    .read(true)
    .write(true)
    .append(false)
    .create(true)
    .create_new(false)                              // błąd, jeśli istnieje
    .truncate(false)
    .open(path: &Text) -> IoResult<File>
```

### Metody typu `File` {#file-methods}

```verum
f.size() -> IoResult<Int>
f.set_len(size: Int) -> IoResult<()>
f.sync_all() -> IoResult<()>                        // fsync
f.sync_data() -> IoResult<()>                       // fdatasync
f.try_clone() -> IoResult<File>
f.as_raw_fd() -> Int

// Implementuje Read, Write, Seek, Drop, Clone
```

### Funkcje pomocnicze (poziom pliku) {#convenience-helpers-file-level}

```verum
file.read(path: &Text) -> IoResult<List<Byte>>
file.read_to_string(path: &Text) -> IoResult<Text>
file.write(path: &Text, contents: &Text) -> IoResult<()>
file.write_bytes(path: &Text, bytes: &[Byte]) -> IoResult<()>
```

Moduł nadrzędny `core.io` reeksportuje `file.read` jako `read_file` oraz
`file.write` jako `write_file`, aby proste nazwy funkcji nie przesłaniały
metod protokołów `Read.read` ani `Write.write`.

`core.io.file.read_async(&path).await` zwraca pełną sekwencję bajtów,
w tym pustą listę dla pustego pliku. Otwarcie nieistniejącego pliku daje
błąd wejścia/wyjścia, którego rodzajem jest `IoErrorKind.NotFound`.

`AsyncFile` jest właścicielem swojego deskryptora. Wyjście z zakresu
zamyka go. `get_ref()` i `get_mut()` pożyczają leżący pod spodem `File`.
`into_inner()` konsumuje wrapper i przekazuje otwarty deskryptor do
zwracanego `File`.

### Stałe flag otwierania (stabilne w POSIX) {#open-flag-constants-posix-stable}

```verum
const O_RDONLY: Int = 0x0000;
const O_WRONLY: Int = 0x0001;
const O_RDWR:   Int = 0x0002;
const O_CREAT:  Int = 0x0200;
const O_EXCL:   Int = 0x0800;
const O_TRUNC:  Int = 0x0400;
const O_APPEND: Int = 0x0008;
```

Każdy bit modyfikatora (CREAT/EXCL/TRUNC/APPEND) ma ustawiony pojedynczy
bit i jest parami rozłączny — zweryfikowane przez
`law_modifier_flags_pairwise_disjoint` w `core-tests/io/file/property_test.vr`.

---

## Buforowane wejście/wyjście {#buffered-i-o}

```verum
BufReader.new(R) -> BufReader<R>                    // domyślna pojemność 8192
BufReader.with_capacity(capacity: Int, R)           // ograniczone od dołu przez MIN=64
br.capacity() -> Int
br.get_ref() -> &R
br.get_mut() -> &mut R
br.into_inner() -> R

BufWriter.new(W) -> BufWriter<W>                    // domyślna pojemność 8192
BufWriter.with_capacity(capacity: Int, W)
bw.capacity() -> Int
bw.buffer_len() -> Int                              // liczba zbuforowanych bajtów
bw.flush() -> IoResult<()>
bw.into_inner() -> Result<W, IntoInnerError<W>>

LineWriter.new(W) -> LineWriter<W>                  // opróżnia przy '\n'

// Funkcje pomocnicze
copy<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> IoResult<Int>
read_all<R: Read>(reader: &mut R) -> IoResult<List<Byte>>

const DEFAULT_BUF_CAPACITY: Int = 8192;
const MIN_BUF_CAPACITY: Int = 64;
```

`copy` czyta aż do EOF i kończy każdy zapis przed odczytaniem kolejnego
bloku. Zwraca liczbę skopiowanych bajtów. `read_all` zwraca bajty w
kolejności źródłowej. Obie funkcje pomocnicze ponawiają przerwane odczyty,
a domyślna implementacja `write_all` ponawia przerwane zapisy. Czytnik lub
obiekt zapisujący raportujący ujemną liczbę albo więcej bajtów niż
dostarczony wycinek powoduje błąd `InvalidData`. Zerowy zapis przy
pozostałych bajtach powoduje `WriteZero`.

Po krótkim zapisie zakończonym błędem `BufWriter` zachowuje niezapisany
sufiks. Ponowienie `flush()` wznawia od jego pierwszego bajtu. Jeśli
`into_inner()` zwróci `IntoInnerError`, jego metoda `into_inner()`
odzyskuje buforowany obiekt zapisujący.

`LineWriter.write()` zwraca liczbę przyjętych bajtów wejściowych. Jeśli
opróżnienie bufora zawiedzie po przyjęciu części wiersza, kolejny zapis,
jawne `flush` lub `into_inner()` zgłasza ten błąd. Ponów próbę od
zaraportowanej liczby bajtów.

### Kursor {#cursor}

```verum
BufferCursor.new(inner: T) -> BufferCursor<T>
// `Cursor<T>` jest kanonicznym aliasem dla `BufferCursor<T>` w `core.io.buffer`.
c.position() -> Int
c.set_position(pos: Int)
c.get_ref() / c.get_mut() / c.into_inner()

// Dla Cursor<List<Byte>>: implementuje Read + Write + Seek + BufRead.
```

Dla własnościowej listy bajtów lub pożyczonego wycinka bajtów odczyt na
końcu lub poza końcem zwraca zero oraz zachowuje pozycję kursora i bajty
docelowe. Ujemna pozycja odczytu zwraca `InvalidInput`. Dla własnościowej
listy `fill_buf()` zwraca pusty wycinek na EOF, a `consume(n)` przesuwa
pozycję o co najwyżej liczbę dostępnych bajtów.

### `FdReader` {#fdreader}

```verum
FdReader.from_borrowed_fd(fd: Int) -> FdReader      // zamyka wywołujący
FdReader.from_owned_fd(fd: Int) -> FdReader         // zamyka drop
r.raw_fd() -> Int

// Implementuje Read. Łączy się z funkcją uruchomieniową verum_fd_read_chunk,
// która wewnętrznie obsługuje ponowienia przy EINTR.
```

### Idiomatyczne przetwarzanie wierszy {#idiomatic-line-processing-post-io-1}

> **Znane ograniczenie — tylko interpreter:** W kompilacji AOT
> `BufReader.read_until` ulega awarii na pierwszym wierszu, ponieważ jego
> wewnętrzna pętla `available.iter().enumerate()` gubi konwencję referencji
> wewnętrznego iteratora przez generyczny adapter. Czytanie wiersz po
> wierszu przez `BufReader.lines()` działa więc tylko w interpreterze;
> `read_to_string` i `write` działają na obu poziomach wykonania.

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

## Standardowe strumienie {#standard-streams}

```verum
stdin() -> Stdin
stdout() -> Stdout
stderr() -> Stderr

// Blokowanie (wrappery znacznikowe — nie zapewniają wzajemnego wykluczania):
stdin().lock() -> StdinLock
stdout().lock() -> StdoutLock
stderr().lock() -> StderrLock
```

### Funkcje wypisujące (wolnostojące, bez IoResult) {#print-functions-free-no-ioresult}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)
```

### Funkcje pomocnicze odczytu {#read-helpers}

```verum
read_line() -> IoResult<Text>                      // bez końcowego znaku nowej linii
read_int() -> IoResult<Int>
read_float() -> IoResult<Float>
```

---

## Path i PathBuf {#path-and-pathbuf}

`Path` to niemodyfikowalna wartość języka Verum przechowująca `Text`;
`PathBuf` to jej modyfikowalny odpowiednik. Oba typy zawierają poprawny
tekst UTF-8.

### Konstrukcja {#construction}

```verum
Path.new(s: &Text) -> Path
Path.from_str(s: &Text) -> Path

PathBuf.new() -> PathBuf
PathBuf.with_capacity(capacity: Int) -> PathBuf
PathBuf.from(s: &Text) -> PathBuf
PathBuf.from_str(s: &Text) -> PathBuf
PathBuf.default() -> PathBuf                       // == new()
```

### Inspekcja {#inspection}

```verum
p.as_str() -> &Text
p.to_text() -> Text
p.to_path_buf() -> PathBuf
p.is_empty() -> Bool
p.is_absolute() -> Bool       // Unix: zaczyna się od / ; Windows: litera dysku lub UNC
p.is_relative() -> Bool       // !is_absolute()
p.has_root() -> Bool          // alias dla is_absolute()

p.parent() -> Maybe<Path>
p.file_name() -> Maybe<Text>
p.file_stem() -> Maybe<Text>  // file_name bez rozszerzenia
p.extension() -> Maybe<Text>
p.ancestors() -> Ancestors
p.components() -> Components
p.iter() -> PathIter

p.starts_with(prefix: &Path) -> Bool
p.ends_with(suffix: &Path) -> Bool                 // po składowych
p.strip_prefix(prefix: &Path) -> Maybe<Path>

p.exists() -> Bool                                 // odpytuje system plików
p.is_file() -> Bool / p.is_dir() -> Bool           // dla dowiązań symbolicznych użyj fs.is_symlink(&p)
```

### Mutacja (PathBuf) {#mutation-pathbuf}

```verum
pb.push(component: &Path)                          // dopisuje z separatorem
pb.push_str(component: &Text)
pb.pop() -> Bool                                   // zwraca false w katalogu głównym
pb.set_file_name(name: &Text)
pb.set_extension(ext: &Text) -> Bool
pb.clear() / pb.reserve(additional: Int)
pb.capacity() -> Int
```

### `Component` {#component}

```verum
type Component is
    | Prefix(Text)              // litera dysku Windows (np. "C:") lub UNC
    | RootDir                   // początkowe "/" lub "\\"
    | CurDir                    // "."
    | ParentDir                 // ".."
    | Normal(Text);

c.as_text() -> Maybe<&Text>     // Some dla Prefix/Normal, None dla pozostałych
c.to_text() -> Text             // RootDir → "/", CurDir → ".", itp.
```

`PathBuf.as_path()` zwraca własnościową wartość `Path`. Wywołujący może
ją zachować po wyjściu bufora z zakresu. Modyfikacja bufora pozostawia
zwrócony tekst ścieżki nietknięty.

### Kanonizacja {#canonicalisation}

```verum
normalize(path: &Path) -> PathBuf   // leksykalne rozwiązywanie "." / "..", bez odpytywania systemu plików
fs.canonicalize(&path) -> IoResult<PathBuf>   // rozwiązuje dowiązania symboliczne (odpytuje dysk)
```

Normalizacja leksykalna zachowuje bajty UTF-8 każdej zwykłej składowej
ścieżki. Usuwa `.` oraz znosi poprzedzającą składową dla każdego `..`.
Ścieżka bezwzględna zatrzymuje się na swoim korzeniu. Ścieżka względna
zachowuje początkowe składowe `..`, a pusty wynik staje się `.`.
W systemie Unix ukośnik wsteczny jest zwykłym znakiem nazwy pliku. Ścieżki
Windows używają prefiksów dysków lub UNC i akceptują dowolny z obu
separatorów między składowymi.

### Stałe {#constants}

```verum
const MAIN_SEPARATOR: Char = '/';        // Unix
const MAIN_SEPARATOR: Char = '\\';       // Windows
```

---

## Operacje na systemie plików {#filesystem-operations}

```verum
fs.metadata(&path) -> IoResult<Metadata>             // podąża za dowiązaniami symbolicznymi
fs.symlink_metadata(&path) -> IoResult<Metadata>     // nie podąża za dowiązaniami symbolicznymi
fs.exists(&path) -> Bool
fs.is_file(&path) -> Bool
fs.is_dir(&path) -> Bool
fs.is_symlink(&path) -> Bool

fs.create_dir(&path) -> IoResult<()>
fs.create_dir_all(&path) -> IoResult<()>            // jak mkdir -p
fs.remove_file(&path) -> IoResult<()>
fs.remove_dir(&path) -> IoResult<()>                // musi być pusty
fs.remove_dir_all(&path) -> IoResult<()>            // rekurencyjnie
fs.rename(&from, &to) -> IoResult<()>
fs.copy(&from, &to) -> IoResult<Int>                // zwraca liczbę skopiowanych bajtów
fs.hard_link(&src, &dst) -> IoResult<()>
fs.symlink(&src, &dst) -> IoResult<()>
fs.read_link(&path) -> IoResult<PathBuf>
fs.canonicalize(&path) -> IoResult<PathBuf>

fs.read_dir(&path) -> IoResult<ReadDir>             // iterator wartości DirEntry
fs.walk_dir(&path) -> IoResult<WalkDir>             // rekurencyjnie

fs.temp_dir() -> PathBuf
fs.current_dir() -> IoResult<PathBuf>
fs.set_current_dir(&path) -> IoResult<()>

fs.set_permissions(&path, perm: Permissions) -> IoResult<()>
```

Importuj `read_dir` z `core.io.fs`, `core.io` lub `core.io.prelude` w
systemach Linux, macOS i Windows. W systemie FreeBSD ten iterator jest
niedostępny. Implementacja dla Windows używa ścieżek szerokoznakowych i
odrzuca błędnie zakodowane nazwy UTF-16. Przechodzenie katalogów i
rozwiązywanie dowiązań w systemie Windows nie posiadają pełnej walidacji
end-to-end.

Wiszące dowiązanie symboliczne ma własne metadane. Wywołanie na nim
`symlink_metadata` zwraca wartość z ustawionym `is_symlink()`. Wywołanie
`metadata` zwraca błąd wynikający z wyszukiwania brakującego celu.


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

| Metoda | Zwraca |
|---|---|
| `ft.is_file()` | `Bool` |
| `ft.is_dir()` | `Bool` |
| `ft.is_symlink()` | `Bool` |


> **Uwaga:** 4-wariantowy typ `FileType` scala 8 typów POSIX (urządzenia
> blokowe / znakowe / FIFO / gniazda trafiają do wariantu `Unknown`).
> Odbiorcy potrzebujący pełnego zestawu muszą badać bity trybu pliku
> danej platformy przez niskopoziomowy interfejs `stat`. Testy POSIX
> `S_IS*` opisują klasyfikacje bitowe; same w sobie nie wymagają
> linkowania z libc.

### `Permissions` (Unix) {#permissions-unix}

```verum
type Permissions is { mode: Int };

Permissions.from_mode(mode: Int) -> Permissions
p.mode() -> Int                          // zamaskowane bitowo przez PERM_MASK (0o7777)
p.readonly() -> Bool                     // bit zapisu właściciela (S_IWUSR) nieustawiony
p.set_readonly(readonly: Bool)
```

> **Uwaga:** Zdefiniowane pod `@cfg(unix)`; brak odpowiednika dla systemu Windows.

### `DirEntry` {#direntry}

```verum
entry.path() -> Path
entry.file_name() -> &Text
entry.file_type() -> FileType
entry.metadata() -> IoResult<Metadata>
```

### `WalkDir` {#walkdir}

Rekurencyjne przechodzenie katalogów zwraca kolejne `IoResult<DirEntry>`.

---

## Procesy {#processes}

```verum
type Stdio is Inherit | Piped | Null;

type ExitStatus is { raw: Int };
es.success() -> Bool             // zakończony normalnie z kodem 0
es.is_exited() -> Bool           // WIFEXITED
es.is_signaled() -> Bool         // WIFSIGNALED
es.signal() -> Int               // 0, jeśli nie zakończony sygnałem
es.code() -> Int                 // WEXITSTATUS, ma znaczenie tylko gdy is_exited()

type Output is { status: ExitStatus, stdout_bytes: List<Byte>, stderr_bytes: List<Byte> };
o.stdout() -> Text
o.stderr() -> Text

type Command is { ... };          // płynny konstruktor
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

> **Znane ograniczenie:** Metody typu `Command` oraz `run` zwracają
> `Result<_, Text>` zamiast `IoResult<_>`, przez co gubią strukturalne
> wartości `IoErrorKind` przenoszone przez pozostałą część `core.io`.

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

### Funkcja pomocnicza `run` {#run-convenience}

```verum
run(program: Text, args: List<Text>) -> Result<Output, Text>
```

---

## Silnik wejścia/wyjścia (`core.io.engine`) {#i-o-engine-core-io-engine}

Natywne dla platformy asynchroniczne multipleksowanie wejścia/wyjścia przez
`kqueue` (macOS/BSD), `epoll` (Linux) lub IOCP (Windows), połączone z
niskopoziomową konfiguracją gniazd (`Socket`) oraz asynchronicznymi operacjami
na gniazdach wspieranymi przez silnik (`AsyncSocket`). Używane wewnętrznie przez
`core.net.*` oraz nieblokującą ścieżkę trasowania wejścia/wyjścia.

### `IoEngine` i `IoEvent` {#ioengine-and-ioevent}

```verum
type IoEngine is { handle: Int };
type IoEvent is { flags: Int };

const IO_ENGINE_DEFAULT_CAPACITY: Int = 256;
const IO_ENGINE_MAX_CAPACITY: Int = 65536;
const IO_ENGINE_MAX_POLL_EVENTS: Int = 4096;

IoEngine.new() -> IoEngine
IoEngine.with_capacity(capacity: Int) -> IoEngine   // przycinane do [default, MAX_CAPACITY]

IoEvent.Read() -> IoEvent           // flags = 1 (EPOLLIN / EVFILT_READ)
IoEvent.Write() -> IoEvent          // flags = 2 (EPOLLOUT / EVFILT_WRITE)
IoEvent.ReadWrite() -> IoEvent      // flags = 3 (Read | Write)

e.register(fd: Int, event: IoEvent) -> Int
e.deregister(fd: Int) -> Int
e.modify(fd: Int, event: IoEvent) -> Int
e.poll(max: Int, timeout_ns: Int) -> Int            // timeout_ns: -1 blokujące, 0 nieblokujące
e.is_ready(fd: Int, event: IoEvent) -> Bool         // niekonsumujące sprawdzenie gotowości
e.take_ready(fd: Int, event: IoEvent) -> Bool       // konsumujące sprawdzenie gotowości
e.destroy()
e.is_valid() -> Bool
```

### `Socket` — funkcje pomocnicze opcji gniazd {#socket-socket-option-helpers}

Statyczne metody przestrzeni nazw opakowujące surowe funkcje wbudowane opcji
gniazd na deskryptorze pliku:

| Metoda | Sygnatura | Zachowanie |
|---|---|---|
| `Socket.set_nonblocking` | `fn set_nonblocking(fd: Int) -> Int` | Włącza tryb nieblokujący dla `fd`. |
| `Socket.set_blocking` | `fn set_blocking(fd: Int) -> Int` | Przywraca tryb blokujący dla `fd`. |
| `Socket.set_reuseaddr` | `fn set_reuseaddr(fd: Int) -> Int` | Włącza `SO_REUSEADDR`. |
| `Socket.set_nodelay` | `fn set_nodelay(fd: Int) -> Int` | Włącza `TCP_NODELAY` (wyłącza algorytm Nagle'a). |
| `Socket.set_keepalive` | `fn set_keepalive(fd: Int) -> Int` | Włącza `SO_KEEPALIVE`. |
| `Socket.get_error` | `fn get_error(fd: Int) -> Int` | Odczytuje oczekujący błąd gniazda (`SO_ERROR`). |

### `AsyncSocket` — operacje na gniazdach wspierane przez silnik {#asyncsocket-engine-backed-socket-operations}

Opakowuje współdzielony uchwyt `IoEngine` do wykonywania operacji akceptacji,
odczytu i zapisu sterowanych gotowością z nanosekundowymi limitami czasu
(`-1` blokuje bezterminowo, `0` jest nieblokujące; nieprawidłowe uchwyty,
deskryptory, bufory lub ujemne limity czasu zwracają `-1`, natomiast odczyt
lub zapis o zerowej długości zwraca `0`):

| Metoda | Sygnatura | Zachowanie |
|---|---|---|
| `AsyncSocket.new` | `fn new(engine: IoEngine) -> AsyncSocket` | Wiąże operacje gniazda z `engine`. |
| `accept` | `fn accept(&self, listen_fd: Int, timeout_ns: Int) -> Int` | Oczekuje na przychodzące połączenie na `listen_fd`; zwraca zaakceptowany fd lub `-1`. |
| `read` | `fn read(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Oczekuje na gotowość do odczytu i wczytuje do `len` bajtów pod surowy adres bufora `buf`. |
| `write` | `fn write(&self, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int` | Oczekuje na gotowość do zapisu i zapisuje do `len` bajtów spod surowego adresu bufora `buf`. |

---

## Typy narzędziowe (w `protocols.vr`) {#utility-types-in-protocols-vr}

```verum
type EmptyReader is ();              // zawsze 0 bajtów; implementuje Read oraz AsyncRead
type ByteRepeat is { byte: Byte };   // w nieskończoność zwraca podany bajt; implementuje Read, AsyncRead oraz byte(&self) -> Byte
type Sink is ();                     // obiekt zapisujący odrzucający całe wejście; implementuje Write oraz AsyncWrite

empty_reader() -> EmptyReader
repeat_byte(byte: Byte) -> ByteRepeat
sink() -> Sink
```

`EmptyReader` i `ByteRepeat` implementują `AsyncRead` (a `Sink` implementuje `AsyncWrite`) w `core.async.io_protocols`, dzięki czemu można je przekazywać bezpośrednio do `read_async`, `write_async` oraz `flush_async`. `ByteRepeat.byte(&self) -> Byte` odczytuje skonfigurowany bajt bez ujawniania pola prywatnego.

Typ `Cursor<T>` w pamięci jest zdefiniowany kanonicznie w `core.io.buffer`
jako `public type Cursor<T> is BufferCursor<T>;` (należy montować z `core.io.buffer`).

### Czytniki adaptujące {#adapter-readers}

```verum
type Chain<T: Read, U: Read> is { ... };   // najpierw cały T, potem U
type Take<T: Read> is { inner: T, limit: Int };

t.limit() -> Int
t.set_limit(limit: Int)
t.get_ref() / t.get_mut() / t.into_inner()
```

### Iteratory {#iterators}

Każdy iterator wejścia/wyjścia w `core.io` — `BytesIter<R>`, `LinesIter<R>`, `SplitIter<R>`,
`StdinLines`, `ReadDir`, `WalkDir`, `Ancestors`, `Components` oraz `PathIter` —
implementuje zarówno `Iterator`, jak i `IntoIterator`, dzięki czemu każdy z nich może być
użyty bezpośrednio w pętli `for` (`for anc in path.ancestors() { ... }`, `for entry in fs.read_dir(&dir)? { ... }`).

```verum
type BytesIter<R: Read>;             // Iterator + IntoIterator<Item = IoResult<Byte>>
type LinesIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<Text>>
type SplitIter<R: BufRead>;          // Iterator + IntoIterator<Item = IoResult<List<Byte>>>
```

---

## Znane ograniczenia {#open-defects}

Poniższe ograniczenia dotyczą modułu `core.io`:

| Obszar | Ograniczenie |
|---|---|
| Dyspozycja metod protokołów | Przesłanianie nazw prostych może błędnie dysponować metody `Read`/`Write`/`Seek`/`BufRead` na adapterach zdefiniowanych w `protocols.vr` (`EmptyReader`, `Sink`). |
| `Path.file_name` | Końcowe separatory ścieżki wymagają starannej obsługi na granicach znaków i bajtów. |
| Blokady standardowych strumieni | `Stdin.lock`, `Stdout.lock` oraz `Stderr.lock` działają jako wrappery znacznikowe bez wzajemnego wykluczania. |
| `FileType` | Udostępnia cztery warianty (`File`, `Dir`, `Symlink`, `Unknown`) zamiast typów urządzeń, FIFO i gniazd z POSIX. |
| `Command` / `Output` | `Command.{spawn, output, status}` oraz `run` zwracają `Result<_, Text>` zamiast `IoResult<T>`, a `Output.stdout`/`stderr` zwracają `Text` zamiast surowych bajtów (surowe bajty przechowują pola `stdout_bytes`/`stderr_bytes`). |
| `ExitStatus` (Windows) | Przechowuje bezpośrednio surowy kod zakończenia procesu Windows (`is_exited()` zawsze zwraca `true`; `is_signaled()` zawsze zwraca `false`, a `signal()` zwraca `0`). |
| `IoEngine` | Wieloplatformowe multipleksowanie asynchronicznego wejścia/wyjścia (`io_uring` / `kqueue` / IOCP) pozostaje częściowe. |

:::caution{title="Pokrycie uruchomieniowe wejścia/wyjścia plików File w systemie Windows"}

Moduł `core/io/file.vr` wiąże operacje plikowe dla systemu Windows
(`windows_open_file`, `windows_close_file`, `read_descriptor`,
`write_descriptor`, `windows_seek_file`, `windows_duplicate_file`,
`file_size`, `full_fsync` oraz `truncate`) poprzez `core.sys.windows.kernel32`
i `core.sys.common`, a `core/io/fs.vr` wiąże operacje katalogowe,
metadanych, usuwania, zmiany nazwy, dowiązań twardych, kanonizacji,
bieżącego katalogu oraz `ReadDir` dla systemu Windows. Jednak bieżąca
zgodność uruchomieniowa end-to-end dla `File` i `fs` wykonuje się
obecnie w systemach **Linux i macOS**; wykonanie uruchomieniowe w
systemie Windows pozostaje niezweryfikowane na runnerach CI.

:::

---

## Odniesienia {#cross-references}

- **[net](/pl/docs/stdlib/net)** — gniazda TCP/UDP implementują `Read`/`Write`/`AsyncRead`/`AsyncWrite`.
- **[async](/pl/docs/stdlib/async)** — egzekutor napędzający asynchroniczne wejście/wyjście.
- **[text](/pl/docs/stdlib/text)** — parsowanie i formatowanie tekstu odczytanego z plików.
- **[sys](/pl/docs/stdlib/sys)** — wywołania systemowe V-LLSI leżące u podstaw `fs.*`.

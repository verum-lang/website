---
sidebar_position: 5
title: Archiwum
description: "Twórz i waliduj archiwa tar USTAR/GNU/PAX (core.archive.tar), przeglądaj widoki ArchiveEntry i TarEntry, egzekwuj ograniczone ścisłe odczytywanie oraz komponuj z core.compress."
status: partial
status_detail: "Zapis tar USTAR/GNU/PAX, ścisłe ograniczone odczytywanie, uniwersalne przebiegi w obie strony Archive/TarFormat oraz kompozycja potoków gzip są pokryte w interpreterze w core-tests/archive/{tar,mod}; równoważność natywnego AOT oraz formaty zip/ar/cpio pozostają śledzone."
locale: "pl"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/pl/docs/stdlib/archive"
---

# `core.archive` — pakowanie archiwów plikowych {#core-archive-file-archive-packaging}

`core.archive` zapewnia pakowanie archiwów wieloplikowych w **Pierścieniu 4
(language-services)**. Oddziela pakowanie (`List<Entry> -> List<Byte>`) od
kompresji strumienia bajtów ([`core.compress`](/pl/docs/stdlib/compress)):
`core.archive.tar` odczytuje i zapisuje nieskompresowane strumienie tar,
a wywołujący jawnie nakładają lub zdejmują warstwy gzip bądź zstd.

Używaj `core.archive.tar.read_archive_strict` z jawnymi limitami
`TarReadLimits` za każdym razem, gdy odczytujesz niezaufane archiwa.
Waliduje ona pełne ramkowanie, granice liczbowe, rozszerzenia oraz dopełnienie
zerami przed zwróceniem jakichkolwiek wpisów.

## Układ modułu {#module-layout}

| Moduł | Eksporty |
| --- | --- |
| `core.archive` | `public module tar`, protokół `Archive`, `ArchiveEntry` (oraz gettery), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, uniwersalne konstruktory (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), nieprefiksowane re-eksporty `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` oraz re-eksporty funkcji z prefiksem `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` oraz konstruktory wpisów) z `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (oraz gettery), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Wybór API archiwizacji {#choosing-an-archive-api}

| Potrzeba | API | Uwagi dotyczące bezpieczeństwa / granic |
| --- | --- | --- |
| Odczyt niezaufanych lub dostarczanych z zewnątrz archiwów tar | `read_archive_strict(bytes, &limits)` | Egzekwuje jawne limity `TarReadLimits` (bajty wejścia, wpisy, zawartość, rozszerzenia PAX, dopełnienie końcowe) przed zwróceniem jakichkolwiek wpisów |
| Odczyt zaufanych wewnętrznych buforów tar | `read_archive(bytes)` | Wygodny dekoder bez niestandardowego dostrajania budżetu zasobów |
| Zapis przenośnych archiwów tar (w tym długich ścieżek) | `write_archive(&entries)` | Emituje nagłówki USTAR z dwoma końcowymi blokami zer; automatycznie dopisuje z przodu nagłówki PAX, gdy ścieżki przekraczają 155 + 100 bajtów |
| Tworzenie lub rozpakowywanie paczek `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/pl/docs/stdlib/compress) (`Gzip` / `Zstd`) | Najpierw zawsze ograniczaj wynik dekompresji (`Gzip.decode_single` / `Zstd.decode`), a następnie przekazuj zdekompresowane bajty do `read_archive_strict` |
| Pisanie niezależnych od formatu potoków archiwizacji | Protokół `Archive` + `TarFormat` / `adapter_for` | Wykorzystuje uniwersalne abstrakcje `ArchiveEntry`, `ArchiveEntryKind` oraz `ArchiveAlgorithm` |

## Szybki start: tworzenie i ścisła weryfikacja archiwum tar {#quick-start}

Ten kompletny program buduje archiwum tar zawierające jeden wpis binarny
i waliduje je z jawnymi limitami `TarReadLimits` (uruchamiane przez
`verum run --tier interpret`):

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

## Komponowanie `core.archive` z `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` celowo utrzymuje kompresję jako warstwę ortogonalną. Aby
utworzyć i bezpiecznie rozpakować paczkę `.tar.gz`, zakoduj bajty tar przy
użyciu `core.compress.mod_gzip.Gzip.encode` przy zapisie i zdekoduj
ograniczonym `Gzip.decode_single` przed przekazaniem zdekompresowanych bajtów
do `read_archive_strict` przy odczycie:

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

Zamień `Gzip.encode` / `Gzip.decode_single` na `core.compress.mod_zstd.Zstd.encode` /
`Zstd.decode`, aby tworzyć i weryfikować paczki `.tar.zst` z tą samą
dwuetapową dyscypliną ograniczania.

## `core.archive.tar` — Wpisy tar, typy i zapis {#core-archive-tar-tar-entries-types-and-writing}

### Pola i zapożyczone widoki `TarEntry` {#tarentry-borrowed-views}

Wszystkie dziesięć pól `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) ma widoczność `public`, a `TarEntry` udostępnia również metody widoków zapożyczonych, dzięki czemu wywołujący mogą przeglądać ścieżki, rodzaje i binarne ładunki przez referencję bez kopiowania:

| Metoda | Zwracany typ | Znaczenie |
| --- | --- | --- |
| `path()` | `&Text` | Ścieżka w archiwum używająca separatorów `/` (niezwalidowana; wywołujący muszą znormalizować/odfiltrować przed wypakowaniem na dysk). |
| `entry_type()` | `&EntryType` | Zwykły plik, katalog, dowiązanie symboliczne/twarde (przenoszące docelowe `&Text`) lub specjalny typ tar. |
| `content()` | `&List<Byte>` | Dokładny ładunek binarny (niepusty wyłącznie dla zwykłych plików). |
| `mode()` | `Int` | Bity uprawnień POSIX (na przykład `0o644` lub `0o755`). |
| `mtime()` | `Int` | Czas modyfikacji w sekundach uniksowych. |

### `EntryType` i konstruktory {#entrytype-and-constructors}

`EntryType` ma dziewięć wariantów (`RegularFile`, `Directory`, `Symlink(Text)`,
`Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`,
`PaxGlobalHeader`), odwzorowanych na kanoniczne bajty ASCII flag typu USTAR
(`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) poprzez
`entry_type_byte(&EntryType) -> Byte`.

| Konstruktor (`core.archive.tar`) | Sygnatura | Uwagi |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Zwykły plik; ustawia `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Wpis katalogu z pustą zawartością. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Dowiązanie symboliczne z konwencjonalnymi uprawnieniami `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Dowiązanie symboliczne zachowujące jawny tryb POSIX. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Dowiązanie twarde przechowujące `target` bez dostępu do systemu plików. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` emituje
nagłówki USTAR z dwoma kończącymi 512-bajtowymi blokami zerowymi. Ścieżki,
których nie można podzielić na granicy `/` na 155-bajtowy prefiks i 100-bajtową
nazwę, automatycznie otrzymują poprzedzający lokalny nagłówek rozszerzony PAX
przenoszący `path`.

`TarError` (9 wariantów, implementujący `Display`, `Debug`, `Clone`, `PartialEq` oraz `Eq`): `TruncatedArchive`,
`BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`,
`NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Ścisłe odczytywanie kompletnego strumienia {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>`
waliduje cały nieskompresowany bufor tar względem jawnego profilu oraz budżetu
zasobów przed zwróceniem jakichkolwiek wpisów.

**Akceptowany profil:**

- Dokładne 512-bajtowe nagłówki USTAR (`"ustar\000"`) i GNU (`"ustar  \0"`) ze sprawdzonymi sumami kontrolnymi oraz nieujemnymi polami ósemkowymi lub binarnymi GNU.
- Zwykłe pliki (`'0'` / NUL), katalogi (`'5'`), dowiązania twarde (`'1'`) i dowiązania symboliczne (`'2'`).
- Rozszerzenia GNU dla długich ścieżek (`'L'`) i długich dowiązań (`'K'`) (muszą kończyć się pojedynczym znakiem NUL i nie zawierać osadzonych NUL).
- Co najwyżej jeden lokalny nagłówek PAX (`'x'`) na wpis, ograniczony do kluczy `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` oraz całkowitoliczbowego `mtime`. `size` w PAX określa ładunek i dopełnienie wpisu, nigdy ciało samego nagłówka rozszerzenia.

**Odrzucane dane wejściowe:**

- Globalny PAX (`'g'`), pliki rzadkie (sparse), urządzenia znakowe/blokowe, FIFO, nieznane flagi typu oraz nieznane klucze PAX.
- Tekst niebędący poprawnym UTF-8, osadzone znaki NUL w rozszerzeniach, zduplikowane lub konkurujące nadpisania GNU/PAX, osierocone rozszerzenia, wpisy niebędące plikami z niezerowym ładunkiem, liczby ujemne lub ułamkowe oraz pola binarne GNU z ustawionym bitem znaku.
- Niezerowe dopełnienie ładunku, brakujące lub izolowane zerowe bloki kończące oraz niezerowe lub niewyrównane do bloku dane na końcu strumienia.

### `TarReadLimits`, `TarReadLimit` i `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Każde pole `TarReadLimits` jest publiczne i musi być nieujemne (`0` zabrania
danego zasobu; nawet puste poprawne archiwum wymaga `max_input_bytes >= 1024`
dla dwóch zerowych bloków kończących). `TarReadLimits` implementuje `Default`
(64 MiB wejścia/łącznej zawartości, 10 000 wpisów/rozszerzeń, 16 MiB na wpis,
1 MiB bajtów rozszerzeń, 4 KiB tekstu, 10 KiB dopełnienia końcowego), `Clone`,
`PartialEq`, `Eq` oraz `Debug`:

| Pole `TarReadLimits` | Pasujący wariant `TarReadLimit` | Kontrolowany budżet |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Całkowita długość nieskompresowanego bufora wejściowego. |
| `max_entries` | `EntryCount` | Zwracane wpisy (z wyłączeniem nagłówków rozszerzeń). |
| `max_entry_bytes` | `EntryBytes` | Rozmiar ładunku pojedynczego zwracanego wpisu. |
| `max_total_content_bytes` | `TotalContentBytes` | Łączne bajty ładunków wszystkich zwracanych wpisów. |
| `max_extensions` | `ExtensionCount` | Liczba nagłówków rozszerzeń PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Łączne bajty ładunków we wszystkich nagłówkach rozszerzeń. |
| `max_text_bytes` | `TextBytes` | Długość w bajtach dowolnej zdekodowanej ścieżki, celu dowiązania lub nazwy właściciela. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Pełne bloki zerowe dozwolone po dwóch wymaganych blokach końcowych. |

`TarReadLimit` implementuje `Clone`, `PartialEq` oraz `Eq`. `TarReadError` (11 wariantów, implementujący `Display`, `Debug`, `Clone`, `PartialEq` oraz `Eq`): `Format(TarError)`,
`InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`,
`MissingTerminator`, `InvalidTerminator`, `TrailingData`,
`InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`,
`UnsupportedPaxKey(Text)`.

### Przyjęcie przez aplikację i czytnik pobłażliwy {#application-admission-and-the-permissive-reader}

:::caution{title="Ścisła walidacja formatu nie oznacza bezpieczeństwa wypakowywania"}
`read_archive_strict` waliduje wyłącznie ramkowanie sieciowe oraz limity zasobów. Przed wypakowaniem niezaufanego archiwum na dysk aplikacje muszą niezależnie odrzucać ścieżki bezwzględne, składowe przechodzenia w górę `..`, zduplikowane lub kolidujące ścieżki plików/katalogów oraz niechciane dowiązania symboliczne lub twarde, a także ograniczać rozrost skompresowanych danych przed parsowaniem tar. Zobacz [archiwa źródłowe](/pl/docs/tooling/cog-packages#source-archive) dla sprawdzeń publikacji Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` zachowuje
dotychczasowe pobłażliwe zachowanie ramkowania (tolerując brakujące bloki
końcowe i globalne nagłówki PAX bez limitów zasobów). `TarFormat.unpack`
deleguje do `read_archive`; wywołuj bezpośrednio `read_archive_strict` zawsze,
gdy wymagana jest ścisła walidacja przyjęcia.

## Uniwersalny protokół `Archive` i `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` definiuje warstwę niezależną od formatu nad `ArchiveEntry`
oraz protokołem `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Akcesory i konstruktory `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` przechowuje swoje pola jako prywatne i udostępnia pięć
akcesorów tylko do odczytu:

| Metoda | Zwracany typ | Znaczenie |
| --- | --- | --- |
| `path()` | `&Text` | Ścieżka wpisu wewnątrz archiwum. |
| `mode()` | `Int` | Bity uprawnień POSIX (na przykład `0o644`). |
| `mtime()` | `Int` | Czas modyfikacji w sekundach uniksowych (`0`, jeśli nie ustawiono). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` lub `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Bajty ładunku pliku (niepuste dla zwykłych plików). |

Konstruuj uniwersalne wpisy za pomocą `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}`
(korzeń re-eksportuje również konstruktory specyficzne dla tar jako
`tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`,
`tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`,
`tar_read_archive` oraz `tar_write_archive`).

### Praktyczny przykład uniwersalnego `Archive` {#universal-archive-worked-example}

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

### Konwersja `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Funkcja | Sygnatura | Uwagi |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Zachowuje ścieżkę, uprawnienia, mtime, zawartość i obsługiwane cele dowiązań. Odrzuca urządzenia, FIFO i rodzaje PAX błędem `ArchiveError.InvalidEntry`. Pomija `uid`, `gid`, `uname` i `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Odtwarza `TarEntry` z domyślnymi metadanymi właściciela (`uid/gid = Some(0)`, puste `uname`/`gname`). |

### Dyspozycja algorytmów {#algorithm-dispatch}

`tar_format() -> TarFormat` konstruuje konkretny adapter tar implementujący
`Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>`
zwraca `ArchiveError.UnsupportedAlgorithm` dla niezaimplementowanych formatów;
zauważ, że dynamiczna koercja `Heap<dyn Archive>` może zawieść w ścisłym
sprawdzaniu źródeł, dlatego wybieraj bezpośrednio `tar_format()`.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Konkretny adapter |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Niezaimplementowany (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Niezaimplementowany (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Niezaimplementowany (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` oraz `ArchiveError` implementują `Clone`, `PartialEq` i `Eq`; `TarFormat` implementuje `Default`, `Clone` i `Debug`. `ArchiveError` implementuje również `Display` i `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — uniwersalny protokół `Archive`, `TarFormat`, `ArchiveEntry`, konwersje, `TarReadLimits.default()` oraz kompozycja `.tar.gz` pokryte w interpreterze. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — moduł zapisujący USTAR/GNU/PAX, ścisły ograniczony czytnik, widoki wpisów oraz taksonomia błędów pokryte w interpreterze. |

## Zobacz także {#see-also}

- [`core.compress`](/pl/docs/stdlib/compress) — kodeki gzip, Brotli, Zstd i LZ4 komponowane wokół strumieni archiwów.
- [`core.encoding`](/pl/docs/stdlib/encoding) — formaty serializacji danych ustrukturyzowanych.
- [`core.io`](/pl/docs/stdlib/io) — prymitywy we/wy strumieni bajtowych.
- [Archiwa źródłowe Cog](/pl/docs/tooling/cog-packages#source-archive) — układ archiwum pakietu i sprawdzenia manifestu.

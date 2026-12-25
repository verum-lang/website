---
sidebar_position: 5
title: Archiwum
description: "Twórz archiwa tar, przeglądaj zapożyczone widoki wpisów oraz waliduj kompletne ograniczone strumienie archiwów."
status: regression-only
locale: "pl"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/pl/docs/stdlib/archive"
---

# `core.archive` — pakowanie archiwów plikowych {#core-archive-file-archive-packaging}

Archiwum grupuje nazwane wpisy w jeden strumień bajtów. Kompresja jest
oddzielna: `core.archive.tar` odczytuje i zapisuje bajty tar;
`core.compress.mod_gzip.Gzip` dekoduje bajty gzip, zanim trafią one do
czytnika tar.

Do pełnej walidacji danych wejściowych użyj `read_archive_strict`. Sprawdza ona
ramkowanie oraz limity zasobów przed zwróceniem wpisów. Wywołujący nadal musi
zwalidować ścieżki, rodzaje wpisów i metadane aplikacji przed użyciem
niezaufanego archiwum.

## Tworzenie i inspekcja archiwum tar {#create-and-inspect-a-tar-archive}

Ten kompletny program zapisuje wpis pliku binarnego i odczytuje go z powrotem
z jawnymi limitami. Uruchom go w projekcie za pomocą `verum run --tier interpret`.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

Przykład sprawdza wykonanie w interpreterze. Nie dowodzi natywnego wsparcia
AOT dla każdej operacji archiwum.

## Zapożyczone widoki wpisów {#borrowed-entry-views}

`TarEntry` przechowuje swoje pola prywatnie. Akcesory zapożyczają przechowywane
wartości; odczyt ścieżki, rodzaju lub ładunku nie wymaga kopiowania całego
wpisu.

| Metoda | Typ zwracany | Znaczenie |
|---|---|---|
| `path()` | `&Text` | Ścieżka w archiwum z separatorami `/`. |
| `entry_type()` | `&EntryType` | Zwykły plik, katalog, dowiązanie lub inny rodzaj tar. |
| `content()` | `&List<Byte>` | Dokładny ładunek binarny. |
| `mode()` | `Int` | Bity trybu POSIX. |
| `mtime()` | `Int` | Czas modyfikacji w sekundach uniksowych. |

Utrzymuj zapożyczony widok w obrębie czasu życia jego wpisu. Wykonaj jawną
kopię, gdy wartość musi przeżyć tego właściciela. Zbadaj `EntryType.Symlink(target)`
oraz `EntryType.Hardlink(target)`, aby odczytać cel dowiązania; dowiązanie
nie jest zwykłym plikiem.

## Konstruktory i zapis {#constructors-and-writing}

Następujące funkcje znajdują się w `core.archive.tar` i zwracają `TarEntry`:

| Konstruktor | Argumenty |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; tryb domyślny to `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` zwraca `Result<List<Byte>, TarError>` zawierający
nieskompresowane bajty tar. Nie zapisuje plików, nie kompresuje wyniku ani nie
udziela uprawnienia do rozpakowywania wpisów. Aby opakować bajty tar w gzip,
przekaż je z poziomem kompresji i buforem wyjściowym do [`Gzip.encode`](/pl/docs/stdlib/compress).

## Ścisły odczyt kompletnego strumienia {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` zwraca
`Result<List<TarEntry>, TarReadError>`. Obsługiwany profil obejmuje:

- Dokładne nagłówki USTAR i GNU, w tym sprawdzane nieujemne liczby ósemkowe i binarne GNU.
- Zwykłe pliki, katalogi, dowiązania symboliczne i dowiązania twarde.
- Rozszerzenia GNU dla długich ścieżek i długich celów dowiązań.
- Jeden lokalny nagłówek PAX na wpis, z polami `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` oraz całkowitoliczbowym `mtime`. Pole `size` w PAX steruje
  fizycznym ładunkiem i dopełnieniem kolejnego wpisu.

Ścieżki i metadane tekstowe muszą być zakodowane w UTF-8. Czytnik odrzuca
osadzone bajty NUL w wartościach rozszerzeń, duplikujące się lub konkurujące
rozszerzenia, osierocone rozszerzenia, globalny PAX, pliki rzadkie, urządzenia,
kolejki FIFO, nieznane klucze PAX i nieobsługiwane flagi typów. Ujemne lub
ułamkowe metadane liczbowe są odrzucane. Niejednoznaczne liczby binarne GNU z
ustawionym bitem znaku są odrzucane.

Każdy ładunek wymaga pełnego dopełnienia zerami. Archiwum musi kończyć się
dwoma blokami zerowymi; pozostałe dane wejściowe muszą składać się wyłącznie z
ograniczonych pełnych bloków zerowych. W przypadku błędu późniejszego wpisu lub
bajtów końcowych nie jest zwracana żadna częściowa lista wpisów.

### Limity zasobów {#resource-limits}

Każde pole `TarReadLimits` jest publiczne i wymagane. Wszystkie limity są
nieujemne; zero zabrania użycia danego zasobu. Poprawne puste archiwum nadal
wymaga co najmniej 1024 bajtów wejściowych na dwa bloki kończące.

| Pole | Budżet |
|---|---|
| `max_input_bytes` | Całkowite nieskompresowane wejście tar. |
| `max_entries` | Zwracane wpisy, z wyłączeniem nagłówków rozszerzeń. |
| `max_entry_bytes` | Bajty ładunku pojedynczego zwracanego wpisu. |
| `max_total_content_bytes` | Łączne bajty ładunku zwracanych wpisów. |
| `max_extensions` | Liczba nagłówków rozszerzeń. |
| `max_extension_bytes` | Łączne bajty ładunku rozszerzeń. |
| `max_text_bytes` | Długość zdekodowanego pola tekstowego. |
| `max_trailing_padding_bytes` | Dopełnienie zerowe po wymaganych blokach końcowych. |

Przekroczenia limitów zwracają `TarReadError.LimitExceeded(TarReadLimit)`
wskazujące przekroczony budżet. Pozostałe błędy rozróżniają zniekształcone
nagłówki, dopełnienie, znaczniki końca, dane końcowe oraz rekordy rozszerzeń.
`TarReadError.Format(TarError)` zachowuje źródłowy błąd nagłówka lub liczbowy;
`TarReadError.InvalidLimits` odrzuca ujemny budżet.

### Dopuszczenie na poziomie aplikacji {#application-admission}

Ścisła walidacja formatu nie czyni ścieżek archiwum bezpiecznymi do
rozpakowania. Aplikacje muszą niezależnie odrzucać ścieżki bezwzględne,
przechodzenie ścieżek w górę (`..`), zduplikowane nazwy oraz sprzeczne ścieżki
plik/katalog, a także zdecydować, czy dozwolone są dowiązania. Skompresowane
dane wejściowe wymagają przed parsowaniem osobnego limitu dekompresji.
Publikacja coga wymaga ponadto zgodności sumy kontrolnej i manifestu; zobacz
[archiwa źródłowe](/pl/docs/tooling/cog-packages#source-archive).

### Czytnik permisywny {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` zachowuje
swoje dotychczasowe permisywne zachowanie. Nie jest to walidator dopuszczenia:
nie wymaga ścisłego ramkowania całego wejścia i nie implementuje ścisłego
profilu GNU. `TarFormat.unpack` korzysta z tego czytnika; użyj bezpośrednio
`read_archive_strict`, gdy wymagany jest ścisły kontrakt.

## Uniwersalny protokół archiwów {#universal-archive-protocol}

`core.archive.Archive` definiuje `algorithm()`, `pack(&List<ArchiveEntry>)` oraz
`unpack(&[Byte])`. Pakowanie zwraca bajty archiwum; rozpakowywanie zwraca wpisy;
obie operacje zwracają `Result<…, ArchiveError>`.

`ArchiveEntry` przechowuje prywatnie ścieżkę, tryb POSIX, czas modyfikacji,
rodzaj oraz ładunek binarny. `ArchiveEntryKind` reprezentuje zwykłe pliki,
katalogi, dowiązania symboliczne i dowiązania twarde. Funkcje modułu
nadrzędnego `entry_for_file`, `entry_for_directory` oraz `entry_for_symlink`
tworzą wpisy uniwersalne. Ich odpowiedniki w `core.archive.tar` tworzą wpisy
specyficzne dla formatu; moduł nadrzędny re-eksportuje te konstruktory również
z przedrostkiem `tar_`.

### Adaptery TarEntry ↔ ArchiveEntry {#tarentry-archiveentry-adapters}

| Funkcja | Wynik |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

Konwersje korzystają z publicznych zapożyczonych widoków i konstruktorów.
Zachowują ścieżkę, tryb, czas modyfikacji, zawartość binarną oraz obsługiwane
cele dowiązań. Nieobsługiwane rodzaje tar zwracają `ArchiveError.InvalidEntry`;
nigdy nie są zmieniane na zwykłe pliki. `TarFormat.unpack` propaguje ten błąd
bez zwracania częściowej uniwersalnej listy wpisów.

Model uniwersalny nie zawiera pól UID, GID ani nazwy właściciela. Pola te są
tracone przy konwersji; konwersja powrotna używa domyślnych wartości właściciela
z konstruktorów tar. Używaj bezpośrednio `TarEntry`, gdy metadane własności
specyficzne dla formatu mają znaczenie.

### Dyspozycja algorytmów {#algorithm-dispatch}

`tar_format() -> TarFormat` konstruuje konkretny adapter tar. Deklarowana
funkcja `adapter_for(ArchiveAlgorithm)` zwraca
`Result<Heap<dyn Archive>, ArchiveError>`; jej ogólna koercja sterty do
protokołu nie jest potwierdzona przez przykłady z konkretnym adapterem i może
nie przejść ścisłego sprawdzania źródeł. Użyj konkretnego adaptera, gdy ta
fabryka jest odrzucana.

| Algorytm | Znacznik | Rozszerzenia | Adapter |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Niezaimplementowany. |
| `Ar` | `ar` | `a`, `ar` | Niezaimplementowany. |
| `Cpio` | `cpio` | `cpio` | Niezaimplementowany. |

`archive_algorithm_tag` oraz `archive_algorithm_extensions` przyjmują
`&ArchiveAlgorithm`; identyfikują wybrany format bez inspekcji bajtów.
Niedostępne adaptery zwracają `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`.
Błędy formatu używają `ArchiveError.Format(Text)`; nieobsługiwane wpisy używają
`ArchiveError.InvalidEntry(Text)`.

## Odniesienia do implementacji {#implementation-references}

- [Źródło i publiczne API dla tar](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Uniwersalne adaptery archiwów](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Wykonywalne testy kontrolne archiwów](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)

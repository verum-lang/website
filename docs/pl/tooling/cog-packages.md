---
sidebar_position: 3
title: Pakiety Cog
description: "Dokumentacja Verum: Pakiety Cog."
locale: "pl"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/pl/docs/tooling/cog-packages"
---

# Pakiety Cog {#cog-packages}

**Cog** to jednostka dystrybucji pakietów w języku Verum. Interfejs CLI pakietów
publikuje archiwa źródłowe oraz metadane do skonfigurowanego rejestru HTTP.
Skompilowane archiwa `.vbca` mają osobny
[przepływ pracy prekompilacji](/pl/docs/reference/cli-commands#verum-cog-precompile).

Referencyjny rejestr implementuje uwierzytelnianie bearer, kontrolę przyjmowania
archiwów oraz niezmienne rekordy wydań. Operatorzy mogą używać domyślnego
magazynu w systemie plików albo wybrać PostgreSQL. Aby sprawdzić pakiet cog
lokalnie, uruchom `verum package publish --dry-run`.

Interpreter dla systemu macOS zbudowany ze starszym archiwum biblioteki standardowej
może związać swój port TCP i przyjmować połączenia bez zwracania odpowiedzi HTTP.
Przed wysłaniem pakietu do samodzielnie hostowanej instancji wyślij nieuwierzytelnione
żądanie `GET /api/v1/cogs/publish`. Działająca trasa publikacji zwraca
`405 Method Not Allowed` z nagłówkiem `Allow: POST`. Sprawdza to trasę HTTP.
Aby zweryfikować trwałość zapisu, opublikuj pakiet w rejestrze testowym, zrestartuj
go z tym samym magazynem i pobierz wydanie po nazwie i wersji.

W przypadku PostgreSQL zastosuj obie migracje schematu rejestru we właściwej
kolejności, nadaj jego roli uruchomieniowej uprawnienia `SELECT` i `INSERT` dla
`public.verum_publications` oraz ustaw `VERUM_REGISTRY_STORAGE=postgres`.
Migracja projekcji odrzuca wypełnioną tabelę starszego typu; nie wymyśla brakujących
metadanych wydania.

Adapter zapisuje kompletny rekord oraz projekcję jego nazwy, wersji i indeksu
w jednym wstawieniu. Identyczna ponowna próba musi być zgodna z oryginalnymi
bajtami i projekcją; inna zawartość pod tymi samymi współrzędnymi zwraca konflikt.
Testy na poziomie PostgreSQL sprawdzają równoległe zapisy, wycofywanie transakcji
oraz odzyskiwanie po nieczystym restarcie. Przebudowany adapter Verum oraz pełny
przepływ pracy od publikacji HTTP po instalację wciąż wymagają weryfikacji
kompleksowej (end-to-end). Zobacz
[konfigurację rejestru i polecenia testowe](https://github.com/verum-lang/registry/blob/main/README.md).

## Szybki start {#quick-start}

Parsuj i sprawdzaj semantyczne wersje pakietów za pomocą `core.base.semver.SemVer`,
dopasowując ciągi wersji zadeklarowane w `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Konfiguracja rejestru {#configure-a-registry}

Ustaw bazowy adres URL rejestru jawnie w pliku `Verum.toml` projektu:

```toml
[registry]
index = "https://registry.example.com"
```

Zastąp przykładowy adres URL adresem własnego rejestru. Mimo nazwy pola jest
to bazowy adres URL: operacje pakietowe dopisują `/api/v1` oraz swój punkt
końcowy. Nie umieszczaj `/api/v1` w polu `index`.

Polecenia `verum package publish`, `search` oraz `install` korzystają z tego
ustawienia. Nieprawidłowy manifest projektu powoduje błąd zamiast cichego wyboru
innego rejestru. Bez jawnego ustawienia operacje oparte na manifeście oraz
operacje bez projektu używają tego samego domyślnego adresu bazowego,
`https://vcogs.io`. Skonfiguruj adres URL, gdy używasz rejestru hostowanego
samodzielnie. Wybranie domyślnego adresu nie przesądza o dostępności usługi.

[Lokalny rejestr pakietów cog](/pl/docs/tooling/cog-registry) to osobny katalog
manifestów weryfikacyjnych, z własnymi poleceniami `verum cog-registry`.

## Publikacja {#publishing}

Uruchamiaj te polecenia z katalogu projektu cog:

```bash
verum package publish --dry-run
verum package publish
```

Uruchomienie próbne (`--dry-run`) waliduje manifest oraz zależności publikacji,
tworzy archiwum źródłowe, oblicza jego skrót SHA-256 i sprawdza metadane
publikacji oraz limity rozmiaru. Nie wysyła danych ani nie wymaga tokenu
uwierzytelniania. Po walidacji usuwa tymczasowe archiwum.

Tworzenie archiwum sprawdza kompletność strumienia tar, strumienia gzip oraz
końcowe opróżnienie bufora wyjściowego. Błąd na którymkolwiek z tych etapów
przerywa polecenie przed wysłaniem, także podczas uruchomienia próbnego.

Rzeczywiste wysłanie odczytuje zmienną `VERUM_REGISTRY_TOKEN` lub plik
poświadczeń (`<config_dir>/verum/credentials`, szukając wiersza `token = "..."`)
i wysyła żądanie uwierzytelnione tokenem bearer. Przekaż token przez powłokę
lub konfigurację sekretów CI. CLI nie posiada podpolecenia `login`.

Publikacja z drzewa roboczego Git zawierającego niezatwierdzone zmiany jest
odrzucana, chyba że podano flagę `--allow-dirty`. Uruchomienie próbne dopuszcza
zmodyfikowane drzewo. Kompilacja, testy, linting oraz zgodność z wcześniejszym
wydaniem są osobnymi sprawdzeniami; polecenie publikacji ich nie wykonuje.

Klient uznaje operację za udaną wyłącznie wtedy, gdy rejestr zwróci pokwitowanie
JSON, którego nazwa, wersja i suma kontrolna archiwum zgadzają się z żądaniem.
Przekierowania przy publikacji są odrzucane. Zgodne pokwitowanie potwierdza
otrzymanie tych bajtów i współrzędnych; nie poświadcza poprawności kodu źródłowego
ani nie dowodzi trwałości przechowywania.

### Przyjmowanie i niezmienne wydania {#admission-and-immutable-releases}

Referencyjna implementacja publikacji sprawdza przed zapisaniem wydania skrót
archiwum, kompletność strumieni gzip i tar, limity zasobów, bezpieczne ścieżki
względne oraz zgodność między głównym plikiem `Verum.toml` a przesłanymi
metadanymi źródłowymi. Ścieżki w archiwum muszą pozostać rozróżnialne po
konwersji wielkości liter ASCII (case folding). Na przykład `Verum.toml` i
`verum.toml` nie mogą współistnieć w jednym archiwum. Zwykły plik i katalog nie
mogą zajmować tej samej ścieżki, także wtedy, gdy wpis potomny implikuje istnienie
katalogu nadrzędnego. Rejestr odrzuca również dowiązania symboliczne, niekompletne
strumienie oraz niezgodne metadane.

Jeden niezmienny rekord przechowuje dokładne archiwum, pełne metadane,
uwierzytelnionego wydawcę i organ (authority) oraz znacznik czasu serwera.
Pokwitowanie sukcesu jest zwracane po synchronizacji pliku i katalogu.
Identyczna ponowna próba wykonana przez tego samego wydawcę i organ zachowuje
oryginalny rekord oraz znacznik czasu, nawet po rotacji poświadczeń lub restarcie.
Druga poprawna publikacja z innymi metadanymi, bajtami archiwum, wydawcą lub
organem dla tej samej nazwy i wersji powoduje konflikt. Nieczytelne lub
uszkodzone zapisane rekordy powodują błąd; nigdy nie są traktowane jako
nieistniejące wydania.

### Archiwum źródłowe {#source-archive}

Polecenie pakowania tworzy skompresowane za pomocą gzip archiwum tar zawierające:

```text
Verum.toml
src/               # pliki z katalogu źródeł, jeśli istnieje
README.md          # pierwszy dostępny wariant README, jeśli istnieje
LICENSE            # pierwszy dostępny wariant LICENSE, jeśli istnieje
```

Wpis manifestu ma zawsze nazwę `Verum.toml`, również w projektach używających
starszej nazwy zapisanej małymi literami. Dowiązania symboliczne oraz pliki inne
niż zwykłe w katalogu `src/` lub w archiwizowanych wpisach głównych są odrzucane.
To polecenie nie generuje skompilowanego kodu bajtowego, dokumentacji API ani
certyfikatów dowodowych.

Metadane publikacji przenoszą tożsamość, pola opisowe, zależności, cechy
(features) oraz sumę kontrolną SHA-256 dokładnych bajtów archiwum. Domyślne
limity po stronie klienta wynoszą 256 KiB zserializowanych metadanych oraz
64 MiB danych archiwum.

Publikacja źródeł nie akceptuje deklaracji podpisu, dowodu, profilu, IPFS ani
artefaktów pochodnych. Polecenie pakowania wciąż automatycznie wykrywa istniejące
klucze podpisujące; jeśli klucz wygeneruje podpis, publikacja oraz jej
uruchomienie próbne kończą się błędem nieobsługiwanych deklaracji
(unsupported-claims). Publikacja podpisana wymaga dalszej integracji.

## Zależności {#dependencies}

Wpisy w sekcji `[dependencies]` mogą używać wymagania wersji albo deklaracji
szczegółowej:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Metadane publikacji rzutują zwykłą tabelę `[dependencies]`; tabele zależności
deweloperskich i budowania pozostają w zarchiwizowanym manifeście. Ich walidacja
przy publikacji oraz obsługa po stronie odbiorcy nie są jeszcze zintegrowane.
Publikacja zachowuje pola `features`, `optional` oraz `default-features`, w tym
jawne puste listy oraz wartości `false`. Pole `default_features` jest również
akceptowane w manifeście. Szczegółowa publikowana zależność musi zawierać jawne,
poprawne wymaganie wersji; jawna wartość `"*"` jest dozwolona, natomiast brak
wersji powoduje błąd.

Sprawdź [wymaganie publikacji](/pl/docs/reference/verum-toml#version-requirements)
za pomocą [`parse_cargo`](/pl/docs/stdlib/base#version-requirements). Rozszerzona
gramatyka funkcji `parse` akceptuje dodatkowe wyrażenia. Samo parsowanie nie
rozwiązuje ani nie instaluje zależności.

Na potrzeby prac rozwojowych można deklarować źródła lokalne i Git:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Format publikacji źródeł nie potrafi reprezentować pól `path`, `git`, `branch`,
`tag` ani `rev`. Publikacja odrzuca zależność zawierającą którekolwiek z nich,
nawet jeśli podaje ona również wersję. Przed publikacją zastąp jawnie źródła
deweloperskie zależnościami rejestrowymi; nie ma automatycznego przepisywania
ścieżki na wersję.

Nieznane pola szczegółowej deklaracji zależności są błędami podczas ładowania
manifestu. Pola takie jak `ipfs`, `registry`, `package` i `workspace` nie są
akceptowane przez schemat zależności CLI.

Zachowanie deklaracji cech w metadanych publikacji nie przesądza o pełnej
aktywacji cech po stronie odbiorcy. Opcjonalne zależności, cechy domyślne oraz
przechodnia unifikacja cech wymagają jeszcze integracji end-to-end. Zobacz
[dokumentację manifestu](/pl/docs/reference/verum-toml#dependencies-devdependencies-builddependencies),
aby poznać schemat projektu.

## Wyszukiwanie i instalacja {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Z flagą `--version` należy podać dokładną wersję. Chociaż argument jest
parsowany jako wymaganie wersji, to polecenie przekazuje podany tekst do
punktu końcowego wersji; nie wybiera pasującego wydania z zakresu. Pominięcie
flagi korzysta z punktu końcowego najnowszej wersji w rejestrze.

Instalacja pobiera metadane oraz archiwum ze skonfigurowanego rejestru,
sprawdza sumę kontrolną archiwum oraz weryfikuje podpis, jeśli metadane go
zawierają. Następnie aktualizuje zależność projektu oraz plik blokady (lockfile).
Pamięć podręczna archiwów znajduje się w katalogu pamięci podręcznej systemu
operacyjnego, w podkatalogu `verum/cogs`.

Instalacja jednego żądanego pakietu nie ustanawia rozwiązanego, zweryfikowanego
domknięcia zależności przechodnich. Po zmianie zależności uruchom budowanie i
testy projektu; samo udane pobranie nie oznacza akceptacji budowania.

## Model zaufania {#trust-model}

Porównanie sumy kontrolnej potwierdza zgodność z pobranymi metadanymi. Nie
uwierzytelnia ono niezależnie wydawcy. Weryfikacja podpisu, gdy metadane
zawierają podpis, jest oddzielona od decyzji, którym kluczom wydawców ufać.
Nie istnieje opcja pakietu wymagająca zaufanego wydawcy ani określonego poziomu
weryfikacji.

Przed pobraniem archiwum instalator żąda ze skonfigurowanego rejestru raportu
podatności dla wybranego pakietu cog i wersji. Nieudana odpowiedź HTTP, błąd
transportu, zniekształcony raport lub raport wymieniający inny pakiet cog bądź
wersję przerywa instalację. Błędy te występują przed pobraniem lub zapisaniem
archiwum w pamięci podręcznej oraz przed zmianą manifestu lub pliku blokady
projektu.

Poprawny raport zawierający ostrzeżenia o podatnościach wyświetla ostrzeżenia,
a instalacja jest kontynuowana. Komunikat „No known vulnerabilities” jest
wypisywany wyłącznie w przypadku pomyślnej odpowiedzi z poprawnym, pasującym,
pustym raportem. Opisuje on raport rejestru; nie stanowi dowodu na to, że pakiet
jest bezpieczny.

Zobacz [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
w celu poznania walidacji raportu oraz
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
dla samej sekwencji instalacji.

## Zarządzanie zależnościami {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` akceptuje flagę `--version` (domyślnie `"*"` w przypadku pominięcia)
oraz `--dev` lub `--build`, aby wybrać odpowiednio `[dev_dependencies]` lub
`[build_dependencies]` zamiast `[dependencies]`. `deps remove` usuwa wyłącznie
z wybranej tabeli, gdy podano `--dev` lub `--build`, albo ze wszystkich trzech
tabel, gdy nie podano żadnej z tych flag. `deps list` wypisuje `[dependencies]`
i `[dev_dependencies]` (bez `[build_dependencies]`). `deps update` operuje na
`[dependencies]` i opcjonalnie przyjmuje jedną nazwę pakietu. Polecenia te nie
udostępniają flagi `--require-verification`.

`deps update` wymaga pomyślnej odpowiedzi z indeksu wersji. Błędy sieci i HTTP,
zniekształcone odpowiedzi oraz brak pasujących niewycofanych (non-yanked) wersji
są błędami, a nie oznaką aktualności zależności. Odczyt rejestru i rozwiązywanie
kończą się przed zapisem manifestu lub pliku blokady; błąd na tym etapie
pozostawia oba pliki bez zmian.

Klient wysyła żądanie `GET /api/v1/cogs/{name}/index`, zachowując skonfigurowany
prefiks ścieżki bazowej i kodując nazwę pakietu cog jako pojedynczy segment
ścieżki. Wymaga statusu HTTP `200`, zgodnej tożsamości pakietu, poprawnych
dokładnych wersji i sum kontrolnych SHA-256 oraz kompletnych pól `feature` i
`yank`. Zduplikowane wersje lub klucze JSON, częściowe odpowiedzi oraz
przekierowania są błędami. Cała odpowiedź jest ograniczona do 1 MiB i 1024
wersji; przekroczenie któregokolwiek limitu kończy się błędem zamiast zwrócenia
obciętego zbioru wersji.

Serwer referencyjny nie udostępnia jeszcze punktu końcowego indeksu wersji
wymaganego przez `deps update`. Opublikowanie niezmiennego wydania samo w sobie
nie oznacza, że aktualizacje zależności są dostępne.

## Publikacja obszaru roboczego {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Uruchamiaj te polecenia z katalogu głównego obszaru roboczego. Wybierają one
najpierw `Verum.toml`, ze starszym `verum.toml` jako rozwiązaniem awaryjnym,
gdy plik kanoniczny nie istnieje. Nieprawidłowy manifest kanoniczny powoduje
błąd, nawet jeśli istnieje również poprawny starszy plik. `workspace add`
waliduje członka przed dodaniem jego ścieżki; `workspace remove` akceptuje
ścieżkę członka lub nazwę pakietu. Oba polecenia zapisują zmiany członkostwa w
wybranym manifeście obszaru roboczego.

`workspace exec` uruchamia podane polecenie sekwencyjnie w katalogu każdego
zadeklarowanego członka. Brakujący lub nieprawidłowy manifest członka, polecenie,
którego nie można uruchomić, lub niezerowy kod wyjścia procesu potomnego powodują
błąd całego polecenia. Pozostali członkowie nadal są przetwarzani, więc nieudane
wywołanie mogło zakończyć pracę w części z nich.

Każde wywołanie `package publish` stosuje własne sprawdzenia manifestu oraz
zależności. Nie przepisuje ono zależności członków ani nie zapewnia atomowego
wydania wielopakietowego.

## Odnośniki do implementacji {#implementation-references}

Dyspozycja pliku wykonywalnego znajduje się w
[`PackageCommands` oraz `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
[Obsługa pakietów](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
odpowiada za tworzenie archiwów oraz instalację;
[projekcja zależności publikacji](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[kodowanie żądań](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
oraz [sprawdzanie pokwitowań](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
definiują granicę przyjmowania po stronie klienta.

## Zobacz także {#see-also}

- [System budowania](/pl/docs/tooling/build-system)
- [Dokumentacja manifestu](/pl/docs/reference/verum-toml)
- [API biblioteki Cog](/pl/docs/stdlib/cog)
- [Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)

---
sidebar_position: 10
title: "Kompilacja przyrostowa"
description: "Pamięci podręczne kompilacji, granice unieważniania, równoległe sprawdzanie biblioteki standardowej oraz profilowanie."
locale: "pl"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/pl/docs/architecture/incremental-compilation"
---

# Kompilacja przyrostowa {#incremental-compilation}

Verum wykorzystuje kilka pamięci podręcznych na różnych etapach kompilacji.
Sparsowany moduł, skompilowany skrypt i natywny obiekt mają różne dane
wejściowe oraz warunki ważności. Trafienie w jednej pamięci podręcznej nie
oznacza, że pozostałą część budowania można pominąć.

## Szybki start {#quick-start}

Uruchom deterministyczny czysty moduł, którego odcisk palca zawartości pozostaje stabilny przy kolejnych przyrostowych uruchomieniach `verum check` / `verum build`:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## Granice pamięci podręcznych {#cache-boundaries}

| Pamięć podręczna | Ponownie użyta praca | Zakres |
|---|---|---|
| Sparsowane moduły | Parsowanie kodu źródłowego | Stan modułu ładującego wraz ze skrótami źródeł i metadanymi plików |
| Analiza przyrostowa | Niewrażliwe na położenie odciski palców interfejsów i skróty elementów | Analiza kompilatora i LSP; edycje wyłącznie ciał funkcji wykorzystują buforowane sprawdzenia konsumentów i odświeżają zakresy definicji bez ponownego sprawdzania typów w niezmienionych konsumentach |
| Trwała pamięć podręczna CLI `CheckCache` | Czyste werdykty `verum check` dla całego projektu i diagnostyka ostrzeżeń | `target/.verum-check-cache/v1.bin`, kluczowana odciskiem palca projektu BLAKE3 (wyłączana przez `VERUM_NO_CHECK_CACHE=1`) |
| Archiwum biblioteki standardowej i metadane `VRMETA2` | Skompilowane ciała biblioteki i dzielone metadane typów `CoreMetadataIndex` | Zwalidowane archiwum `.vbca` oraz dzielone metadane `VRMETA2` bez kopiowania (zero-copy), dekodowane na żądanie dla każdego przywoływanego modułu stdlib |
| Kod bajtowy skryptów | Kompilacja całego skryptu | `verum run` i jego zapisane domknięcie zależności |
| Obiekty natywne | Obniżanie do LLVM i emisja obiektów | Kwalifikujące się powtórne kompilacje AOT dla tych samych danych wejściowych |

Mechanizmy te nie tworzą jednolitej pamięci podręcznej per funkcja dla VBC,
LLVM IR, plików obiektowych oraz certyfikatów dowodów. Infrastruktura analizy
przyrostowej nie gwarantuje, że każde polecenie pominie każdą niezmienioną
funkcję.

## Tożsamość pamięci podręcznej {#cache-identity}

Pamięci podręczne kodu bajtowego skryptów, trwałego `CheckCache` oraz obiektów
natywnych zawierają skrót zawartości pliku wykonywalnego kompilatora. Zmieniony
kompilator nie może ponownie użyć wpisu wyłącznie dlatego, że zgadzają się
jego wersja, długość pliku i znacznik czasu. Identyczny plik wykonywalny
skopiowany do innej ścieżki zachowuje tę samą tożsamość zawartości. Pliki
wykonywalne muszą pozostać niezmienne podczas działania.

### Trwała pamięć podręczna CLI `CheckCache` {#persistent-cli-checkcache}

`verum check` zapisuje czyste (`0` błędów) werdykty sprawdzenia projektu w pliku
`target/.verum-check-cache/v1.bin`. Klucz pamięci podręcznej BLAKE3 obejmuje:

- tożsamość zawartości pliku wykonywalnego kompilatora,
- rozwiązaną tożsamość biblioteki standardowej oraz nadpisania zmiennych środowiskowych (`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- tryb budowania, tryb weryfikacji, potrójny identyfikator celu / CPU / funkcje docelowe, flagi `cfg` oraz cechy języka,
- bajty manifestu `Verum.toml`, oraz
- każdy posortowany wpis `(module_path, physical_path, content_blake3)` dla wszystkich modułów projektu i lokalnych pakietów `cog` zależnych przez ścieżkę.

Przebiegi zakończone błędem nigdy nie są zapisywane w pamięci podręcznej.
Czyste przebiegi, które wygenerowały ostrzeżenia, serializują te rekordy
`Diagnostic` i odtwarzają je wiernie przy trafieniu w pamięć podręczną. Błędy
we/wy dysku ulegają cichej degradacji, a ustawienie `VERUM_NO_CHECK_CACHE=1`
całkowicie omija pamięć podręczną.

### Niewrażliwe na położenie odciski palców interfejsów i dzielone metadane `VRMETA2` {#interface-fingerprinting-and-vrmeta2}

Podczas przyrostowej analizy IDE i kompilatora eksportowane interfejsy modułów
otrzymują odcisk palca niezależny od przesunięć bajtowych w źródle oraz ciał
funkcji. Gdy w zależności pojawi się zmiana dotycząca wyłącznie ciała funkcji,
konsumenci, których obserwowany odcisk palca interfejsu pozostał bez zmian,
ponownie wykorzystują zbuforowane wyniki sprawdzania typów, podczas gdy zakresy
definicji są odświeżane w miejscu. Zmiany w eksportowanych sygnaturach,
definicjach typów lub reeksportach unieważniają odcisk palca interfejsu i
powodują ponowne sprawdzenie zależnych konsumentów.

Metadane typów biblioteki standardowej dostarczane są w dzielonym formacie
binarnym `VRMETA2`, otwieranym przez `CoreMetadataIndex`. Otwarcie wbudowanego
lub towarzyszącego (sidecar) indeksu `VRMETA2` dekoduje na wstępie jedynie
zwarty katalog modułów najwyższego poziomu (zero-copy dla wbudowanego
sidecara wydaniowego) i ładuje poszczególne fragmenty modułów leniwie przy
pierwszym imporcie, unikając pełnej deserializacji stdlib podczas zimnego
sprawdzenia lub uruchomienia LSP.

Klucze skryptów zawierają również bajty źródłowe, flagi kompilacji oraz schemat
kodu bajtowego. Wyszukiwanie sprawdza zapisane źródło i metadane zależności.
Jeśli tożsamość kompilatora nie może zostać odczytana, nie można utworzyć
klucza skryptu.

Klucz obiektu natywnego zawiera wejściowe bajty źródłowe, skrót pliku
wykonywalnego kompilatora, skrót wybranego wbudowanego archiwum biblioteki
standardowej wraz z pasującymi metadanymi deklaracji oraz konfigurację celu i
obniżania — dzięki czemu samodzielne binaria SDK ponownie wykorzystują
zbuforowane obiekty AOT bez wymagania sąsiedniego drzewa źródeł `core/`.
Niedostępna tożsamość kompilatora wyłącza ponowne użycie obiektów dla danej
kompilacji. Natywna pamięć podręczna jest omijana, gdy jej klucz nie może objąć
kompilacji, w tym przy jawnych nadpisaniach źródeł stdlib, wstrzykniętych
deklaracjach, scalonych modułach projektu lub zewnętrznych `cog`, budowaniach
bez wbudowanego archiwum biblioteki oraz trybach wymagających bezpośredniego
wyjścia LLVM, takich jak LTO czy emisja IR.

Akceptacja przez pamięć podręczną nie zastępuje zobowiązań weryfikacyjnych
programu. Zobacz [buforowanie weryfikacji](/pl/docs/architecture/verification-pipeline#5-6-caching),
gdzie opisano odrębną ścieżkę weryfikacji.

## Kompilacja biblioteki standardowej {#standard-library-compilation}

Prekompilator biblioteki standardowej wykonuje migawkę swoich danych
wejściowych ze źródeł przed sprawdzeniem i wyemitowaniem archiwum. Tożsamość
jego producenta obejmuje lokalne domknięcie zależności Cargo oraz obsługiwane
wejścia budowania. Manifesty Cargo, plik blokady, lokalne źródła zależności
oraz konfiguracja kompilatora uczestniczą w unieważnianiu. Nie stanowi to
deklaracji hermetycznego wykonania dla dowolnych zmiennych środowiskowych
skryptów budowania ani zewnętrznych narzędzi natywnych.

Niezależne sprawdzenia oryginalnych źródeł wykorzystują odizolowany stan
sprawdzania typów oraz ograniczoną pulę wątków roboczych. Wszystkie wybrane
moduły muszą przejść pomyślnie, zanim rozpocznie się obniżanie. Niezależne
błędy są zbierane razem; końcowa diagnostyka zachowuje kolejność źródłową.
Nieudany przebieg nie publikuje swojego archiwum przejściowego jako pomyślnego
wyniku.

Z poziomu kopii roboczej źródeł Verum budżet wątków roboczych można wybrać
jawnie:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1` wybiera dopuszczenie szeregowe. Pominięcie tej opcji używa
domyślnej dostępnej równoległości kompilatora. Budżet wątków roboczych steruje
niezależnymi sprawdzeniami źródeł; nie zrównolegla on każdej fazy generowania
kodu ani konsolidacji. Automatyczne budowania kompilatora przyjmują ten sam
budżet poprzez zmienną `VERUM_PRECOMPILE_THREADS`.

Archiwum jest publikowane wraz z pasującymi metadanymi i potwierdzeniem
producenta. Zbuforowane archiwum musi odpowiadać tym danym wejściowym;
nieaktualne udane budowanie nie kwalifikuje innego drzewa źródeł ani
kompilatora. Zobacz [dokumentację CLI](/pl/docs/tooling/cli), aby zapoznać się
z wytwarzaniem i instalacją archiwum.

## Narzędzia inspekcyjne {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache` zarządza pamięcią podręczną kodu bajtowego skryptów, zazwyczaj
w katalogu `~/.verum/script-cache`. Nie raportuje współczynników trafień
kompilatora per funkcja ani nie zarządza pamięcią podręczną obiektów
natywnych. Obiekty natywne wykorzystują katalog `target/aot-object-cache`
projektu.

W dochodzeniach dotyczących kompilatora zmienna
`RUST_LOG=verum_compiler::profile=info` udostępnia zarejestrowane przedziały
czasowe faz kompilacji. Dodanie
`verum_compiler::phases::semantic_analysis=debug` identyfikuje sprawdzenia
źródeł biblioteki standardowej oraz ich wątki robocze. Do pomiaru należy
dołączyć dokładnego producenta, migawkę źródeł, cel, liczbę wątków roboczych
oraz wynik procesu.

## Interpretacja wydajności {#interpreting-performance}

Mierz osobno czyste budowania, przebudowania na rozgrzanej pamięci podręcznej
oraz nieudane przebiegi diagnostyczne. Nieudany przebieg dopuszczenia nie jest
pełnym czasem kompilacji. Niezoptymalizowana kompilacja kompilatora jest
również innym pomiarem niż zoptymalizowany dystrybuowany plik wykonywalny.

Liczba wątków roboczych może zwiększać przepustowość tam, gdzie sprawdzenia są
niezależne, zwiększając jednocześnie równoległe zużycie pamięci. Porównuj
kompletne obciążenia w tych samych warunkach; ani trafienie w pamięć podręczną,
ani mały równoległy przypadek testowy nie dowodzą uniwersalnego przyspieszenia
ani determinizmu bajt po bajcie dla każdego natywnego budowania.

## Zobacz także {#see-also}

- [Potok kompilacji](/pl/docs/architecture/compilation-pipeline)
- [Wydajność](/pl/docs/guides/performance)
- [Moduły i importy](/pl/docs/language/modules)

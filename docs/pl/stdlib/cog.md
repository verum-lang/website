---
sidebar_position: 9
title: Cog
description: "Biblioteczne API języka Verum do obsługi manifestów, inspekcji skompilowanych archiwów, podpisów i rozwiązywania zależności."
status: regression-only
locale: "pl"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/pl/docs/stdlib/cog"
---

# `core.cog` — podsystem narzędziowy Cog {#core-cog-cog-tooling-subsystem}

`core.cog` udostępnia biblioteczne API języka Verum do parsowania manifestów,
inspekcji skompilowanych archiwów `.vbca`, podpisywania bajtów manifestu i źródeł
oraz rozwiązywania zależności.

Hostowy interfejs CLI pakietów wykorzystuje implementacje w języku Rust w
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Publikuje on źródłowe archiwa tar poprzez
[przepływ pracy pakietów](/pl/docs/tooling/cog-packages). Te biblioteczne API
mają odrębne schematy oraz granice integracji; ich obecność nie oznacza, że
korzysta z nich polecenie CLI ani usługa rejestru.

## Struktura modułu {#layout}

| Plik | Zawartość |
|---|---|
| `mod.vr` | re-eksporty |
| `manifest.vr` | parser i formater `CogManifest` |
| `archive.vr` | nagłówek `.vbca`, indeks modułów i inspekcja ładunku |
| `sign.vr` | podpisy Ed25519 nad skrótami manifestu i źródeł |
| `resolve.vr` | rozwiązywanie zależności w stylu Pubgrub |

## Manifest {#manifest}

Tablica tożsamości to `[cog]`, a nie `[package]`, a zależności są MAPĄ z nazwy
do specyfikacji zamiast listy niosącej własną nazwę. Nie ma pól `build`,
`publish` ani `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // tablica `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // dowolna tablica `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // wyrażenie SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // np. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// Nazwa jest KLUCZEM MAPY, więc specyfikacja jej nie powtarza, a ograniczenie
// wersji jest opcjonalne, ponieważ źródło path/git/workspace niesie swoją
// wersję niejawnie.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` parsuje TOML do `Result<CogManifest, ManifestError>`;
`parse_value(&value)` przyjmuje istniejące `ConfigValue`. `format_text(&manifest)`
zwraca `Result<Text, ManifestError>`, a `format_value(&manifest)` tworzy
`ConfigValue`. Brakujące wymagane pola zwracają `ManifestError.MissingField`.
`default_features` jest wypełniane na podstawie klucza `"default"` wewnątrz
`[features]`, pominięte lub nierozpoznane wartości `[language].profile`
przyjmują domyślnie `LanguageProfile.Application`, a `is_valid_cog_name(&name)`
sprawdza składnię `CogName` jawnie (`parse_text` nie uruchamia jej na
sparsowanych nazwach).

Biblioteka odczytuje `[dev-dependencies]` oraz `[build-dependencies]`, podczas
gdy [manifest hostowego CLI](/pl/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
używa podkreśleń. Biblioteka reprezentuje również źródła rejestru i przestrzeni
roboczej na poziomie pojedynczej zależności, które parser zależności CLI
odrzuca. Traktuj je jako odrębne schematy podczas tworzenia narzędzi; konwersja
między nimi wymaga jawnej walidacji każdego pola.

Źródło: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Format archiwum (`.vbca`) {#archive-format-vbca}

32-bajtowy nagłówek little-endian zawiera magiczny ciąg `VBCA`, wersję główną
i poboczną, flagi, liczbę modułów, przesunięcie indeksu oraz rozmiar indeksu.
Wersja 1.0 przechowuje ładunki modułów między nagłówkiem a indeksem. Starsze
programy zapisujące 1.0 pozostawiały rozmiar indeksu równy zero. Czytniki mogą
wyznaczyć jego zasięg na podstawie długości pliku.

Każdy wpis indeksu zawiera nazwę UTF-8 poprzedzoną jej 32-bitową długością w
bajtach, trzy 64-bitowe pola bez znaku (przesunięcie ładunku, zapisany rozmiar
oraz skrót zawartości) i 32-bitową liczbę zależności, po której następują
32-bitowe indeksy modułów. Program zapisujący oblicza skrót modułu z pierwszych
ośmiu bajtów skrótu BLAKE3 oryginalnego modułu, interpretowanych jako `UInt64`
w porządku little-endian.

| Flaga nagłówka | Wartość |
| --- | --- |
| Biblioteka standardowa | 0x01 |
| Skompresowane ładunki | 0x02 |
| Informacje debugowania | 0x04 |
| Mapa źródeł | 0x08 |
| Usunięte nazwy pól | 0x10 |
| Usunięte nazwy wariantów | 0x20 |
| Usunięte ograniczenia | 0x40 |
| Usunięte szczegóły protokołów | 0x80 |

`read_header(&bytes)` zwraca `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` waliduje indeks, w tym nazwy UTF-8, zduplikowane
nazwy, indeksy zależności oraz granice ładunków, zwracając
`Result<CogArchive, ArchiveError>`. Wynikowe `CogArchive` udostępnia
`header()` oraz `sha256()`, będące szesnastkowym skrótem SHA-256 całego
wejścia pisanym małymi literami. `find_module` zwraca `Maybe<&ModuleEntry>`,
a `module_bytes` zwraca `Maybe<&List<Byte>>` zapożyczające przechowywane bajty,
w tym przedrostek kompresji w skompresowanym archiwum. `total_payload_size`
sumuje zapisane rozmiary. Funkcje pomocnicze flag nagłówka `is_stdlib`,
`is_compressed`, `has_debug_info`, `has_source_map` i `is_stripped` odczytują
`ArchiveHeader.flags`.

`dependency_graph` odwzorowuje nazwy modułów na nazwy ich zależności.
`topological_order` zwraca `Result<List<Text>, Text>` w kolejności zaczynającej
od zależności i zgłasza cykle. Asynchroniczna funkcja `read_archive(&path)`
czyta poprzez `core.io.file.read_async`. Błędy plików przenoszą swój oryginalny
`StreamError` w `ArchiveError.IoFailure`, dzięki czemu wywołujący mogą sprawdzić
jego `kind()`.

[Czytnik w Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
oraz [program zapisujący archiwa](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Podpisywanie Ed25519 {#ed25519-signing}

Moduł podpisujący przyjmuje osobno kanoniczne bajty JSON manifestu oraz bajty
archiwum źródłowego:

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` zawiera `public_key`, `signature`, `manifest_sha256`,
`source_sha256` oraz `signed_at`. Podpisywanym komunikatem jest konkatenacja
dwóch surowych skrótów SHA-256, ze skrótem manifestu na początku. Kanoniczną
reprezentację JSON dostarcza wywołujący; funkcja podpisująca nie kanonizuje
JSON-a. Znacznik czasu jest zapisywany w kopercie i nie wchodzi w skład
podpisywanego komunikatu.

`verify_cog` przelicza oba skróty, porównuje je z kopertą i sprawdza podpis
za pomocą klucza publicznego z koperty. Wywołujący musi osobno ustalić, że
ten klucz należy do upoważnionego wydawcy. `verify_cog_precomputed_hashes`
przyjmuje dwa istniejące skróty `&[Byte; 32]` i pomija haszowanie bajtów
wejściowych; wywołujący odpowiada za pochodzenie tych skrótów.
`signing_message` oblicza i zwraca 64-bajtowy ładunek połączonych skrótów
podpisywany przez `sign_cog`.

Te podpisy biblioteczne nie są akceptowane przez
[protokół publikacji źródeł](/pl/docs/tooling/cog-packages#source-archive).

Źródło: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Rozwiązywanie zależności {#dependency-resolution}

Rozwiązywanie jest asynchroniczne i pozyskuje informacje o pakietach z
`DependencyProvider`:

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

Dostawca implementuje `list_versions` oraz `get_dependencies`. Może również
sterować priorytetem pakietów i wyborem wersji. Solver używa przedziałów wersji,
propagacji ograniczeń oraz wyjaśnień konfliktów, aby dobrać konkretne wersje.
Nie pobiera ani nie uwierzytelnia bajtów archiwum.

`range_from_constraint(&requirement, available)` przyjmuje katalog dostawcy
przez wartość. Zwraca po jednym jednoelementowym przedziale dla każdego
odrębnego pierwszeństwa wersji akceptowanego przez `matches_default`. Katalog
może być nieposortowany i zawierać duplikaty. Dla wymagania takiego jak
`1.2.*` katalog zawierający jedynie `1.2.1` i `1.2.3` daje te dwa punkty.
Późniejsze wydanie `1.2.2` staje się możliwe do wybrania, gdy wywołujący oceni
wymaganie względem zaktualizowanego katalogu. Dopuszczenie wersji wstępnych
(prerelease) następuje zgodnie z każdą alternatywą w sparsowanym wymaganiu.

Rekord `Dependency` zawiera wyłącznie pakiet oraz przedział wersji. Aktywacja
cech (features) oraz polityka zależności deweloperskich muszą zostać obsłużone
przed utworzeniem tych krawędzi; nie są one reprezentowane w zwracanym
`Lockfile`. Ta wartość biblioteczna różni się także od dyskowego schematu pliku
blokady (lockfile) używanego przez hostowy interfejs CLI.

Źródło: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Plik | Status |
|---|---|
| `mod.vr` | **undocumented** — re-eksporty — brak jeszcze zestawu testów zgodności |
| `manifest.vr` | **regression-only** — parsowanie i formatowanie manifestów — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **unverified** — odczyt archiwów — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **unverified** — podpis i weryfikacja Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **unverified** — rozwiązywanie sterowane przez dostawcę; polityka cech i krawędzi deweloperskich leży po stronie wywołującego — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Granice integracji {#integration-boundaries}

Podczas pracy z CLI korzystaj z [dokumentacji manifestu hostowego](/pl/docs/reference/verum-toml)
oraz [poleceń pakietów](/pl/docs/tooling/cog-packages).
Podczas implementacji narzędzi w języku Verum korzystaj z typów i deklaracji
źródłowych tej biblioteki. To, że parser, czytnik archiwów, solver lub funkcja
pomocnicza podpisów przechodzi własne testy, nie dowodzi kompletnego przepływu
publikacji, instalacji i budowania.

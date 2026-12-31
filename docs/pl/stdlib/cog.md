---
sidebar_position: 9
title: Cog
description: "Biblioteczne API języka Verum do obsługi manifestów cogów (verum.toml), inspekcji skompilowanych archiwów .vbca, kopert podpisów Ed25519 oraz rozwiązywania zależności PubGrub."
status: partial
status_detail: "Testy zgodności interpretera przechodzą dla core.cog.{manifest,sign,resolve} (parsowanie manifestów i konwersje zwrotne TOML, podpisywanie/weryfikacja Ed25519 i akcesory CogSignature oraz algebra PubGrub VersionRange/Term/PartialSolution z Dependency). Pełne dekodowanie .vbca read_header oraz asynchroniczna pętla resolve() w interpreterze są śledzone osobno, a te biblioteczne API pozostają odrębne od implementacji w języku Rust w CLI hosta."
locale: "pl"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/pl/docs/stdlib/cog"
---

# `core.cog` — podsystem narzędziowy Cog {#core-cog-cog-tooling-subsystem}

**Warstwa:** Ring 4 (`language-services`) · **Import (`mount`):** `mount core.cog.*;` lub dla podmodułów `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` udostępnia biblioteczne API w czystym Verum do parsowania i formatowania
manifestów cogów, inspekcji skompilowanych archiwów kodu bajtowego `.vbca`,
tworzenia i weryfikowania kopert podpisów Ed25519 dla manifestów i archiwów
źródłowych oraz uruchamiania mechanizmu rozwiązywania zależności w stylu PubGrub.

Hostowe CLI pakietów wykorzystuje implementacje w języku Rust w
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
i publikuje źródłowe archiwa tar poprzez
[przepływ pracy pakietów](/pl/docs/tooling/cog-packages). Te biblioteczne API
mają niezależne schematy i granice integracji; ich obecność nie oznacza, że
wywołuje je bezpośrednio polecenie CLI ani usługa rejestru.

## Wybór API modułu cog {#choosing-a-cog-api}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Parsowanie, walidacja i formatowanie manifestów `verum.toml` `[cog]` w czystym Verum | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Inspekcja nagłówków skompilowanych archiwów `.vbca`, tablic modułów i grafów zależności | `ArchiveHeader`, `ModuleEntry`, czytniki `.vbca` | `core.cog.archive` |
| Podpisywanie i weryfikacja kopert Ed25519 nad skrótami SHA-256 manifestu i archiwum źródłowego | `CogSignature`, funkcje pomocnicze podpisywania i weryfikacji | `core.cog.sign` |
| Rozwiązywanie ograniczeń wersji za pomocą algebry przedziałów PubGrub z wyjaśnieniami konfliktów | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Budowanie, testowanie i publikowanie pakietów z linii poleceń | Hostowe CLI `verum` ([przepływ pracy pakietów](/pl/docs/tooling/cog-packages)) | Zestaw narzędzi hosta (`verum_cli`) |

## Szybki start {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## Struktura modułu {#module-layout}

| Podmoduł | Przeznaczenie |
| --- | --- |
| `core.cog` (`mod.vr`) | Płaskie reeksporty `manifest`, `archive`, `sign` i `resolve` |
| `core.cog.manifest` | Parser, walidator i formater TOML/`ConfigValue` dla `CogManifest` |
| `core.cog.archive` | Inspekcja nagłówka `.vbca`, indeksu modułów, ładunku i grafu zależności |
| `core.cog.sign` | Koperty podpisów Ed25519 nad skrótami SHA-256 manifestu i archiwum źródłowego |
| `core.cog.resolve` | Rozwiązywacz zależności PubGrub, algebra zbiorów przedziałów wersji i wyjaśnienia konfliktów |

## Manifest {#manifest}

Tablica tożsamości to `[cog]` (a nie `[package]`), a zależności są mapami z
nazwy pakietu na `DependencySpec`. Nie ma pól najwyższego poziomu `build`,
`publish` ani `workspace`.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### Funkcje i błędy manifestu {#manifest-functions-and-errors}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Parsuje tekst TOML przez `core.configuration.toml` i deleguje do `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Dekoduje istniejącą tablicę `ConfigValue` do `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formatuje `CogManifest` jako czytelny TOML (komentarze nie są zachowywane) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Serializuje `CogManifest` do `ConfigValue` (używa krótkiej formy tekstowej dla kanonicznych specyfikacji rejestru) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Sprawdza jawnie `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` (`parse_text` nie uruchamia tego automatycznie) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Zwraca `"application"`, `"systems"` lub `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Parsuje znacznik profilu (`parse_value` przyjmuje domyślnie `LanguageProfile.Application` dla brakujących lub nieznanych znaczników) |

| Wariant `ManifestError` | Przyczyna |
| --- | --- |
| `InvalidToml(Text)` | Błąd składni TOML lub serializacji |
| `MissingField(Text)` | Brak wymaganej tablicy lub pola (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Wartość ma niewłaściwy typ `ConfigValue` (`ManifestError` implementuje `Display` i `Debug`) |
| `InvalidName(Text)` | Nieprawidłowa nazwa coga |
| `InvalidVersion(Text)` | Błąd `SemVer.parse` dla `cog.version` |
| `InvalidConstraint(Text)` | Nieprawidłowy `SemVerConstraint` w zależności |
| `InvalidLanguageProfile(Text)` | Nieprawidłowy profil języka |
| `InvalidDependencySource(Text)` | Nieprawidłowe źródło zależności |
| `InvalidLicense(Text)` | Nieprawidłowe wyrażenie licencji SPDX |

Uwagi dotyczące semantyki parsowania:

- `default_features` jest wyodrębniane z klucza `"default"` wewnątrz `[features]`.
- W specyfikacjach zależności w formie tablicy pierwszeństwo źródeł to `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- Biblioteka odczytuje `[dev-dependencies]` oraz `[build-dependencies]` (z myślnikiem), podczas gdy [manifest CLI hosta](/pl/docs/reference/verum-toml#dependencies-devdependencies-builddependencies) używa podkreśleń i odrzuca pola `registry`/`workspace` dla poszczególnych zależności. Podczas łączenia narzędzi należy traktować je jako odrębne schematy.

Źródło: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Format archiwum (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Archiwum VBCA v1.0 składa się z 32-bajtowego nagłówka little-endian, zapisanych
ładunków modułów oraz końcowego indeksu modułów. Każdy wpis indeksu przechowuje
32-bitową długość nazwy UTF-8 i bajty nazwy, trzy 64-bitowe pola bez znaku
(przesunięcie ładunku, zapisany rozmiar, skrót zawartości — pierwsze 8 bajtów
skrótu BLAKE3 interpretowane jako little-endian `UInt64`) oraz 32-bitową liczbę
zależności, po której następują 32-bitowe indeksy modułów. Starsze programy
zapisujące v1.0 pozostawiały `index_size` równe `0`, w którym to przypadku indeks
sięga do EOF.

### Stałe i flagi {#constants-and-flags}

| Stała | Wartość | Znaczenie |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Obsługiwana główna wersja formatu |
| `ARCHIVE_VERSION_MINOR` | `0` | Obsługiwana poboczna wersja formatu |
| `ARCHIVE_HEADER_SIZE` | `32` | Stały rozmiar nagłówka w bajtach |
| `FLAG_IS_STDLIB` | `0x01` | Archiwum biblioteki standardowej |
| `FLAG_COMPRESSED` | `0x02` | Ładunki posiadają ramkowanie kompresji |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Dołączono metadane debugowania |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Dołączono mapę źródeł |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Usunięto nazwy pól rekordów |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Usunięto nazwy wariantów sumy |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Usunięto ograniczenia |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Usunięto szczegóły protokołów |

### Typy i warianty błędów {#types-and-error-variants}

| Typ | Pola / Metody |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (64-znakowy zapis szesnastkowy małymi literami SHA-256 całego archiwum) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, metoda `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Funkcje archiwum {#archive-functions}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Tania walidacja samego nagłówka (magic, wersja, limit liczby modułów) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Waliduje pełny indeks (UTF-8, zduplikowane nazwy, granice zależności, granice ładunków), kopiuje zapisane ładunki, oblicza SHA-256 archiwum |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Czyta plik asynchronicznie przez `core.io.file.read_async` i dekoduje; błędy wejścia/wyjścia pojawiają się w `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Wyszukiwanie liniowe po pełnej kwalifikowanej nazwie modułu |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Pożycza zapisane bajty ładunku (włącznie z prefiksem kompresji, jeśli ustawiono `FLAG_COMPRESSED`) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Sumuje `data_size` po wszystkich wpisach modułów |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Rozwiązuje zależności oparte na indeksach do nazw modułów |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Sortowanie topologiczne z zależnościami na początku; zwraca `Result.Err` podający nazwę ewentualnego cyklu |
| Pomocniki flag | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Sprawdzenia masek bitowych na `ArchiveHeader.flags` |

Źródło: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) oraz [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Podpisywanie Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` wiąże manifest i archiwum źródłowe pojedynczym podpisem Ed25519
nad 64-bajtową konkatenacją `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`.
Wywołujący dostarczają kanoniczną reprezentację JSON; `sign_cog` nie wykonuje
kanonizacji JSON. Znacznik czasu `signed_at` jest metadaną przechowywaną w
kopercie i nie stanowi części podpisywanego komunikatu.

### Typy {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // prywatne; klucz publiczny Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // prywatne; podpis Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // prywatne; SHA-256 kanonicznego JSON manifestu
    source_sha256:   Text { self.len() == 64 },   // prywatne; SHA-256 archiwum źródłowego
    signed_at:       Rfc3339Time,                 // prywatne
};
```

`CogSignature` implementuje również `Clone` i udostępnia akcesory tylko do odczytu `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` oraz `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` implementuje `Display` i `Debug`.

| Wariant `CogSignatureError` | Znaczenie |
| --- | --- |
| `InvalidPublicKey(Text)` | Klucz hex o niewłaściwej długości lub nieprawidłowy hex |
| `InvalidSignature(Text)` | Podpis hex o niewłaściwej długości lub nieprawidłowy hex |
| `InvalidManifestHash(Text)` | Nieprawidłowy skrót manifestu |
| `InvalidSourceHash(Text)` | Nieprawidłowy skrót źródeł |
| `HashMismatch { public expected, public computed }` | Ponownie obliczony lub podany skrót nie zgadza się z kopertą |
| `SignatureFailed(Ed25519Error)` | Bazowy błąd podpisywania Ed25519 |
| `VerificationFailed` | Kryptograficzna weryfikacja Ed25519 nie powiodła się |
| `EncodingError(Text)` | Błąd kodowania koperty |

### Funkcje {#functions}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Oblicza oba skróty SHA-256, podpisuje ich 64-bajtową konkatenację i wpisuje `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Niezależnie ponownie oblicza oba skróty, sprawdza `HashMismatch`, dekoduje klucz/podpis hex i uruchamia ścisłą weryfikację Ed25519 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Weryfikuje kopertę względem 32-bajtowych skrótów dostarczonych przez wywołującego bez ponownego haszowania bajtów wejściowych |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Zwraca dokładny 64-bajtowy połączony ładunek skrótów podpisywany przez `sign_cog` |

Wywołujący muszą niezależnie sprawdzić zaufanie do wydawcy, porównując
`sig.public_key()` z przypiętym lub zaufanym kluczem wydawcy obok weryfikacji
kryptograficznej. Te biblioteczne koperty są odrębne od
[protokołu publikacji źródeł](/pl/docs/tooling/cog-packages#source-archive).

Źródło: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Rozwiązywanie zależności (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` implementuje asynchroniczny rozwiązywacz ograniczeń PubGrub:
kanoniczną algebrę zbiorów przedziałów wersji, termy dodatnie i ujemne,
wyprowadzanie niezgodności sterowane konfliktami z powrotami (backjumping) oraz
strukturalne wyjaśnienia konfliktów.

### Podstawowe typy i protokół {#core-types-and-protocol}

| Typ | Kształt / Warianty | Rola |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Nieprzezroczysty identyfikator pakietu (zwykły lub `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Koniec przedziału |
| `Interval` | `{ lo: Bound, hi: Bound }` | Pojedynczy ciągły przedział wersji |
| `VersionRange` | `{ public intervals: List<Interval> }` | Kanoniczna posortowana lista rozłącznych, niesąsiadujących przedziałów |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(pola prywatne)* | Ograniczenie dodatnie (musi należeć do `range`) lub ujemne (musi być poza `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(prywatne pola wariantów)* | Węzeł drzewa wyprowadzeń dla czytelnych dla człowieka wyjaśnień konfliktów |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(pola prywatne)* | Klauzula konfliktu (koniunkcja termów, które nie mogą zachodzić jednocześnie) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(prywatne pola wariantów)* | Wpis na stosie rozwiązania częściowego |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(pola prywatne)* | Bieżący zapis decyzji rozwiązywacza i wyprowadzeń propagacji jednostkowej |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, konstruktor `Dependency.new(package, constraint)`) | Pojedyncza krawędź zależności zwrócona przez dostawcę |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Odpowiedź dostawcy dla `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Błąd dostawcy ujawniany wewnątrz `ResolveError.Provider` |
| `DependencyProvider` | Protokół: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, domyślne `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), domyślne `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (najwyższa dozwolona) | Granica między czystą logiką rozwiązywacza a indeksami/pamięciami podręcznymi pakietów |
| `Lockfile` | Akcesory `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Rozwiązana przechodnia mapa pakiet-wersja (z wyłączeniem korzenia) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Niespełnialny graf zależności lub błąd dostawcy |

### Algebra i funkcje rozwiązywacza {#algebra-and-solver-functions}

| Grupa | Funkcje |
| --- | --- |
| Konstruktory przedziałów | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Predykaty i operacje przedziałów | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Termy | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Niezgodności | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Rozwiązania częściowe | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Rozwiązywacz najwyższego poziomu | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` przyjmuje katalog dostawcy
przez wartość (nieposortowane listy i duplikaty są normalizowane) i wytwarza po
jednym jednoelementowym przedziale dla każdej odrębnej kolejności akceptowanej
przez `matches_default`, zachowując reguły wersji wstępnych dla każdej gałęzi.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` przenosi wyłącznie nazwę pakietu i `VersionRange`: unifikację
cech oraz filtrowanie zależności deweloperskich musi wykonać wywołujący przed
wygenerowaniem krawędzi, a `Lockfile` nie pobiera ani nie weryfikuje bajtów
archiwum.

Źródło: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Podmoduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (zbiorcze reeksporty zweryfikowanych podmodułów) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) oraz [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — objęto stałe formatu binarnego, flagi oraz `IoFailure`/`io_error_kind`; pełne dekodowanie `.vbca` `read_header` w interpreterze jest śledzone osobno |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — objęto `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` oraz `Dependency`; asynchroniczna pętla `resolve()` w interpreterze jest śledzona osobno |

## Granice integracji {#integration-boundaries}

Korzystaj z [dokumentacji manifestu hosta](/pl/docs/reference/verum-toml) oraz
[poleceń pakietów](/pl/docs/tooling/cog-packages), gdy używasz CLI `verum`.
Korzystaj z `core.cog` podczas budowania natywnych narzędzi, rejestrów lub
walidatorów w języku Verum. Przejście testów jednostkowych na pojedynczym
parserze, czytniku archiwum, pomocniku podpisu lub rozwiązywaczu nie dowodzi
kompletnego przepływu publikacji, instalacji i budowania.

## Zobacz także {#see-also}

- [Dokumentacja manifestu coga (`verum.toml`)](/pl/docs/reference/verum-toml) — schemat manifestu CLI hosta.
- [Pakiety cog](/pl/docs/tooling/cog-packages) — przepływ pracy publikacji i instalacji CLI.
- [`core.configuration`](/pl/docs/stdlib/configuration) — `ConfigValue` oraz adapter TOML używany przez `core.cog.manifest`.
- [`core.security`](/pl/docs/stdlib/security) — prymitywy Ed25519 używane przez `core.cog.sign`.
- [`core.hash`](/pl/docs/stdlib/hash) — haszowanie SHA-256 używane przez `core.cog.archive` i `core.cog.sign`.

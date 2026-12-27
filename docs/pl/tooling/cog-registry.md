---
sidebar_position: 21
title: Lokalny rejestr manifestów cog
description: "Dokumentacja Verum: Lokalny rejestr manifestów cog."
locale: "pl"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/pl/docs/tooling/cog-registry"
---

# Lokalny rejestr manifestów cog {#local-cog-manifest-registry}

`verum cog-registry` przechowuje i przeszukuje manifesty JSON dla treści
zweryfikowanej matematyki w katalogach lokalnych. Każdy manifest opisuje
pakiet cog, jego zadeklarowane zależności, kopertę odtwarzalności,
poświadczenia (attestations) oraz znaczniki wyszukiwania.

Aby publikować pakiety źródłowe w rejestrze sieciowym i zarządzać zależnościami
projektu, użyj [poleceń pakietów cog](/pl/docs/tooling/cog-packages).
Lokalny katalog manifestów ma własny format JSON i sposób przechowywania. Nie
wysyła archiwów źródłowych, nie instaluje zależności ani nie weryfikuje
domknięcia zależności.

## Szybki start {#quick-start}

Porównuj opublikowane wersje pakietów cog za pomocą porządkowania `core.base.semver.SemVer`,
aby zweryfikować zgodność przy aktualizacjach pomniejszych:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Co weryfikują polecenia {#what-the-commands-verify}

Polecenia `publish` i `verify` sprawdzają, czy zapisany w kopercie skrót łańcuchowy
(chain hash) da się ponownie obliczyć z jej trzech składowych łańcuchów skrótu.
Nie obliczają one tych składowych skrótów na nowo z plików źródłowych, środowisk
budowania ani skompilowanych artefaktów. Spójna koperta ustala zatem wyłącznie
wewnętrzną relację między zapisanymi wartościami, bez wykazywania odtwarzalności
ani poprawności matematycznej.

Poświadczenia są przechowywane jako dostarczone metadane. CLI może raportować lub
filtrować według rodzaju poświadczenia, ale nie uwierzytelnia podpisujących, nie
weryfikuje podpisów Ed25519, nie uruchamia sprawdzania dowodów ani nie odtwarza
certyfikatów. Manifest bez żadnych poświadczeń może przejść zarówno `publish`, jak
i `verify`.

## Polecenia i przechowywanie {#commands-and-storage}

Wszystkie podpolecenia akceptują flagę `--output plain|json|markdown`; domyślnie
jest to `plain`. Poniżej znajduje się składnia poleceń z opcjonalnymi
argumentami w nawiasach kwadratowych:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

Flaga `--root` wybiera katalog w systemie plików. Bez niej CLI przeszukuje
bieżący katalog i jego katalogi nadrzędne w poszukiwaniu `Verum.toml`, akceptując
starszy `verum.toml`, i używa `<project>/target/.verum_cache/cog-registry`.
Poza projektem należy podać katalog główny jawnie. Otwarcie katalogu głównego
tworzy katalog, jeśli ten nie istnieje — także w przypadku poleceń `lookup` i
`mirror`.

Flaga `--registry-id` przyjmuje domyślnie wartość `local`. Oznacza ona lokalny
rejestr etykietą; nie wybiera usługi sieciowej, nie uwierzytelnia wydawcy ani
nie zmienia ścieżki przechowywania. Manifesty są zapisywane w
`<root>/<sanitized-name>/<version>.json`, gdzie znaki spoza alfanumerycznych
ASCII, `.`, `-` oraz `_` zastępuje się przez `_`.

Flaga `--version` przyjmuje postać `major.minor.patch` z opcjonalnym niepustym
sufiksem `-prerelease`. Trzy składowe liczbowe muszą mieścić się w 32-bitowych
liczbach całkowitych bez znaku. Polecenia te przyjmują dokładną wersję, a nie
zakres wersji zależności.

### `publish` {#publish}

Odczytuje plik JSON `CogManifest` i zapisuje go pod wybranym katalogiem głównym:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

Polecenie odrzuca niespójną kopertę. Jeśli pod tą samą ścieżką przechowywania
istnieje już manifest, inny skrót łańcuchowy powoduje `VersionConflict` oraz
niezerowy kod wyjścia. Ten sam skrót łańcuchowy jest akceptowany jako operacja
pusta (no-op): pozostawia zapisany manifest bez zmian, w tym jego opis,
znaczniki i poświadczenia.

Porównanie to dotyczy zapisanego skrótu koperty. Nie porównuje archiwów
źródłowych ani nie oblicza skrótu całego manifestu, a pliki JSON pozostają
zwykłymi edytowalnymi plikami na dysku. `publish` nie rozwiązuje ani nie
waliduje zadeklarowanych zależności.

### `lookup` {#lookup}

Odczytuje manifest dla dokładnej nazwy i wersji:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Brakujący wpis, nieczytelny plik lub nieprawidłowy JSON skutkuje niezerowym kodem
wyjścia. Pomyślne wyjście JSON jest wynikiem wyszukiwania z polem `"kind": "Found"`
oraz zagnieżdżonym obiektem `"manifest"`, a nie gołym manifestem nadającym się dla
`publish --manifest`. `lookup` nie wymaga poprawnej koperty ani nie sprawdza,
czy zapisane nazwa i wersja zgadzają się z żądaną ścieżką.

### `search` {#search}

Łączy dowolne opcjonalne filtry. Każdy podany filtr musi zostać dopasowany:

| Opcja | Dopasowanie |
|---|---|
| `--name` | Podciąg nazwy manifestu z uwzględnieniem wielkości liter |
| `--paper-doi` | Dokładny wpis w `tags.paper_doi` |
| `--framework` | Dokładny wpis w `tags.framework_lineage` |
| `--theorem` | Dokładny wpis w `tags.theorem_catalogue` |
| `--require-attestation` | Obecność określonego rodzaju poświadczenia |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Bez filtrów `search` wymienia manifesty, które potrafi odczytać. Nieczytelne lub
zniekształcone wpisy są pomijane. `search` jest operacją odkrywania: dopasowanie
nie potwierdza ważności koperty ani prawdziwości poświadczenia.

### `verify` {#verify}

Ponownie oblicza skrót łańcuchowy i raportuje, które rodzaje poświadczeń są obecne:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Polecenie kończy się niepowodzeniem, jeśli zawiedzie `lookup` lub koperta jest
niespójna. Brak poświadczeń nie powoduje jego błędu. Wartości `attestations` w
JSON to wartości logiczne oznaczające obecność, a nie wyniki weryfikacji
podpisu ani sprawdzania dowodów.

### `consensus` {#consensus}

Porównuje zapisane skróty łańcuchowe w lokalnych katalogach głównych. Należy
podać co najmniej jedną flagę `--mirror`; każda z nich jest ścieżką w systemie
plików, a nie adresem URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI stosuje domyślną politykę biblioteki, która porównuje wyłącznie manifesty
zwrócone jako `Found`. Jej wynik ma następujące granice:

| Wyniki wyszukiwania w mirrorach | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Wszystkie znalezione manifesty mają ten sam skrót łańcuchowy | `true` | Ten skrót |
| Znalezione manifesty mają różne skróty łańcuchowe | `false` | `null` |
| Nie znaleziono żadnego manifestu | `true` | `null` |

Wyniki `NotFound` oraz błędy wyszukiwania w poszczególnych mirrorach nie łamią
zgodności między znalezionymi manifestami. Katalog główny, którego nie można
otworzyć, powoduje błąd polecenia przed porównaniem. Polecenie zwraca niezerowy
kod wyjścia, gdy `consensus` ma wartość `false`, ale nawet wyszukiwanie bez
żadnych wyników może zakończyć się pomyślnie. Sprawdź pole `per_mirror` i
wymagaj oczekiwanych wyników `Found`, zanim uznasz wyjście za dowód dostępności.

Porównanie nie sprawdza ważności koperty, zapisanej tożsamości nazwy/wersji,
podpisów ani minimalnej liczby pomyślnych mirrorów. Same pasujące skróty nie
dowodzą, że każdy mirror posiada pakiet ani że jego treść jest godna zaufania.
Nie istnieją flagi CLI dla kworum ani kluczy zaufanych wydawców.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Tworzy przykład w pamięci i wypisuje wynik jego wyszukania. Nic nie jest
zapisywane w lokalnym katalogu głównym rejestru. Przykład wykorzystuje
syntetyczną treść oraz zastępcze dane poświadczeń; jest to demonstracja
metadanych. Podobnie jak w `lookup`, JSON opakowuje manifest wewnątrz wyniku
`Found`.

## Koperta odtwarzalności {#reproducibility-envelope}

Wytwórca dostarcza bajty reprezentowane przez pola `input_hash`, `build_env_hash`
i `output_hash`. Pola te mają opisywać odpowiednio dane wejściowe, środowisko
budowania oraz dane wyjściowe. Funkcja pomocnicza `CogReproEnvelope::compute` w
bibliotece haszuje każdą dostarczoną sekwencję bajtów za pomocą algorytmu BLAKE3
i koduje wynik jako małe znaki szesnastkowe. Nie wykrywa ona plików ani nie
kompletuje rekordu zestawu narzędzi.

Skrót łańcuchowy jest obliczany na ciągach składowych UTF-8 z separatorami
nowego wiersza i bez końcowego znaku nowego wiersza:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

Sprawdzenie koperty w CLI stosuje ten wzór do łańcuchów znaków w manifeście.
Nie waliduje osobno ich formatu szesnastkowego ani nie przelicza ponownie ich
bajtów źródłowych. Inne pola manifestu, w tym zależności i poświadczenia, nie są
bezpośrednio uwzględniane w tym wzorze.

## Manifest JSON {#manifest-json}

Oto struktura manifestu z poglądowymi zastępnikami skrótu i podpisu. Przed
użyciem pliku z poleceniem `publish` zastąp je wartościami wygenerowanymi dla
własnej treści.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Znaczniki czasu to sekundy uniksowe podane w manifeście. Ograniczenia zależności
są zapisanymi łańcuchami znaków; żadne polecenie z tej rodziny nie rozwiązuje ich,
nie przechodzi po zależnościach ani nie sprawdza domknięcia zależności.

### Rodzaje poświadczeń {#attestation-kinds}

Akceptowane nazwy rodzajów opisują zadeklarowane przez wydawcę dowody:

| Rodzaj | Zadeklarowana kategoria dowodu |
|---|---|
| `verified_ci` | Weryfikacja w CI |
| `honesty` | Audyt uczciwości dowodów |
| `coord` | Spójność adnotacji weryfikacji / ram teoretycznych |
| `cross_format` | Weryfikacja lub sprawdzenia eksportu międzyformatowego |
| `framework_soundness` | Audyt poprawności ram teoretycznych |

Rodzaj, etykieta podpisującego, podpis i znacznik czasu są wartościami
przechowywanymi. Opublikowanie takiego rekordu nie uruchamia wskazanego w nim
audytu. Filtr wyszukiwania `--require-attestation` sprawdza wyłącznie rodzaj.

Dla wywołujących integrujących bibliotekę Rust funkcje `sign_attestation` i
`verify_attestation` udostępniają operacje Ed25519 z jawnie przekazanymi kluczami.
`MultiMirrorClient::lookup_with_consensus_policy` przyjmuje również jawne wymagania
dotyczące kworum, tożsamości i kluczy poświadczeń. Są to osobne interfejsy API
biblioteki; powyższe polecenia CLI nie włączają tych sprawdzeń.

## Powiązane narzędzia i implementacja {#related-tools-and-implementation}

- [Pakiety Cog](/pl/docs/tooling/cog-packages) opisuje polecenia pakietów
  źródłowych oraz zależności projektu.
- [Inspekcja certyfikatów SMT](/pl/docs/tooling/cert-replay) dokumentuje osobne
  narzędzia do inspekcji certyfikatów; lokalny katalog manifestów ich nie
  wywołuje.
- [Procedury obsługi CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  definiują walidację poleceń, wyjście oraz kody wyjścia.
- [Biblioteka rejestru](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  definiuje `CogManifest`, obliczanie koperty, przechowywanie lokalne oraz polityki
  mirrorów.

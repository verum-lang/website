---
sidebar_position: 14
title: Przyrostowa pamięć podręczna weryfikacji
description: "Dokumentacja Verum: Przyrostowa pamięć podręczna weryfikacji."
locale: "pl"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/pl/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Przyrostowa pamięć podręczna weryfikacji dla poszczególnych twierdzeń {#verum-cache-closure-per-theorem-incremental-verification-cache}

W korpusach liczących setki twierdzeń (typowy korpus badawczy obejmuje od 30
do ponad 1000 twierdzeń) pełne ponowne sprawdzanie przy każdym zapisie jest
nieakceptowalne. **Przyrostowa pamięć podręczna oparta na skrócie domknięcia
(closure-hash)** w Verum przechowuje na dysku rekordy `(odcisk → werdykt)` dla
poszczególnych twierdzeń; gdy przebieg `verify` napotka zgodność odcisku dla
werdyktu `Ok`, całkowicie pomija ponowne sprawdzenie przez jądro / SMT.

## Szybki start {#quick-start}

Oblicz deterministyczną stałą odcisku w czasie kompilacji za pomocą `@const fn` i
potwierdź identyczne wyniki w czasie wykonania:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Model mentalny {#mental-model}

Każde twierdzenie posiada typowany **odcisk domknięcia (closure fingerprint)**:

```text
ClosureFingerprint = blake3(
    kernel_version       // przypięta do wydania jądra Verum
    +  signature         // ładunek sygnatury twierdzenia
    +  body              // ładunek ciała dowodu
    +  citations         // posortowane i zdeduplikowane cytowania @framework
)
```

Odcisk zmienia się, gdy:

- Zmienia się sygnatura twierdzenia (zmiana nazwy, dodanie klauzuli `requires`,
  zmiana typu zwracanego).
- Zmienia się ciało dowodu (dodanie taktyki, podmiana celu `apply`).
- Zmienia się przechodni zbiór cytowań `@framework(name, "citation")` (przed
  haszowaniem stosuje się sortowanie i deduplikację — kolejność nie ma
  znaczenia).
- **Zmienia się wersja jądra.** Dowolna modyfikacja reguł jądra zmienia
  przypiętą wersję jądra, co bezwarunkowo unieważnia WSZYSTKIE wpisy pamięci
  podręcznej — zmieniła się granica zaufania.

Wyszukiwanie w pamięci podręcznej zwraca typowaną **decyzję**:

| Decyzja | Znaczenie |
|---|---|
| `Skip` | Odcisk jest zgodny, zapisany werdykt to Ok — całkowicie pomiń ponowne sprawdzenie przez jądro. |
| `Recheck (no_cache_entry)` | Widzimy to twierdzenie po raz pierwszy. |
| `Recheck (fingerprint_mismatch)` | Twierdzenie zmieniło się od czasu zapisania wpisu w pamięci podręcznej. |
| `Recheck (kernel_version_changed)` | Rozbieżność wersji jądra — cała pamięć podręczna została unieważniona. |
| `Recheck (previous_verdict_failed)` | Zapisany werdykt był niepowodzeniem; należy potwierdzić ponownie (jądro mogło poznać nowe reguły). |

Każde ponowne sprawdzenie jest **możliwe do prześledzenia aż do konkretnej
przyczyny** — nie ma cichego przechodzenia dalej. To stanowi rdzeń kontraktu.

## Podłączenie produkcyjne {#production-wiring}

Pamięć podręczna jest wpięta w potok dowodzenia twierdzeń polecenia
`verum verify`. Sterują nią dwie flagi:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — włącza pamięć podręczną. Domyślnie jest wyłączona.
- `--closure-cache-root <PATH>` — nadpisuje katalog główny pamięci podręcznej.
  Implicite włącza `--closure-cache`. Standardowym zastosowaniem w CI jest
  wskazanie współdzielonej ścieżki NFS, aby wielu agentów ponownie
  wykorzystywało zapisane werdykty.

Gdy flaga nie jest ustawiona, katalog główny pamięci podręcznej przyjmuje
domyślnie ścieżkę:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— odzwierciedlając układ katalogu wyjściowego budowania `target/` w Verum.

Podsumowanie przebiegu `verify` zawiera wiersz współczynnika trafień pamięci
podręcznej:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Pamięć podręczna domknięć jest konfigurowana za pomocą flag CLI
(`--closure-cache` i `--closure-cache-root` w `verum verify` oraz `--root` w
`verum cache-closure`). Sekcja `[verify]` pliku `verum.toml` **nie** definiuje
kluczy `closure_cache_*`; jej klucze `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache` i `distributed_cache_trust` konfigurują
oddzielną ogólną pamięć podręczną weryfikacji (zob.
[Dokumentacja → verum.toml](/pl/docs/reference/verum-toml)).

## Dokumentacja podpoleceń {#subcommand-reference}

Podpolecenie `verum cache-closure` stanowi interfejs inspekcji i sterowania
pamięcią podręczną:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Flaga `--root` nadpisuje domyślną lokalizację pamięci podręcznej (tę samą
wartość domyślną co flaga po stronie `verify`). Każde podpolecenie automatycznie
tworzy katalog główny, jeśli go brakuje.

### `stat` {#stat}

Statystyki podsumowujące:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

Pola `hits` i `misses` są licznikami na żywo zarządzanymi przez działającą w
procesie instancję pamięci podręcznej; podpolecenie `stat` raportuje stan **na
dysku** oraz zapisane liczniki (które dla świeżych uchwytów zaczynają się od 0
— są przeznaczone do telemetrii pojedynczego przebiegu w potoku `verify`).

### `list` {#list}

Nazwa każdego twierdzenia znajdującego się obecnie w pamięci podręcznej, po
jednej na wiersz.

### `get <theorem>` {#get}

Wypisuje pojedynczy rekord (odcisk + werdykt). Zwykły tekst:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Zwraca niezerowy kod wyjścia przy brakującej nazwie twierdzenia.

### `clear` {#clear}

Usuwa wszystkie wpisy. Idempotentne (wyczyszczenie pustej pamięci podręcznej
kończy się kodem zero z komunikatem `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Odpytuje pamięć podręczną: raportuje `Skip` / `Recheck` dla podanego odcisku
bez wywoływania jądra. Ładunki sygnatury / ciała / cytowań są haszowane za
pomocą blake3 w celu utworzenia odcisku. Dowolna stabilna serializacja
opracowanego twierdzenia działa poprawnie (potok `verify` robi to
automatycznie); przy doraźnym użyciu z poziomu CLI wystarczy podać ciągi
kanoniczne.

Flaga `--kernel-version` przyjmuje domyślnie wersję uruchomionego jądra.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Kontrakt walidacji {#validation-contract}

<!-- Celowo nieprzypisane do jednego polecenia: poniższe reguły
     obejmują kilka podpoleceń tej rodziny, więc bramka flag CLI
     nie może odczytać ich jako tabeli opcji jednego polecenia. -->

| Reguła | Błąd |
|---|---|
| `--format` inne niż `plain`/`json` | `--format must be 'plain' or 'json'` |
| Puste `decide --signature` | `--signature must be non-empty` |
| Puste `decide --body` | `--body must be non-empty` |
| Brak `get <theorem>` | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

Polecenia `stat` / `list` / `clear` są niezawodne (zwracają kod wyjścia 0 nawet
dla pustego katalogu głównego pamięci podręcznej — tworzą go automatycznie).

## Układ przechowywania {#storage-layout}

Pamięć podręczna zapisuje jeden plik JSON na twierdzenie w katalogu głównym
pamięci podręcznej:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Nazwa pliku = `<sanitized_name>-<short_blake3>.json`. Nazwy są oczyszczane
(znaki alfanumeryczne / `.` / `-` / `_` są zachowywane; wszystko inne jest
zastępowane znakiem `_`); 32-bitowy przyrostek blake3 zapewnia, że różne nazwy
odwzorowują się na różne pliki nawet w razie kolizji oczyszczonych rdzeni nazw.

Kształt pliku JSON:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Uszkodzone lub nieczytelne pliki są po cichu traktowane jako „brak wpisu” —
błędy parsowania łagodnie degradują do ponownego sprawdzenia zamiast zatruwać
cały przebieg.

## Rozproszona pamięć podręczna (CI) {#distributed-cache-ci}

Dla agentów CI współdzielących pamięć podręczną wskaż flagą
`--closure-cache-root` zamontowaną ścieżkę NFS (lub zsynchronizuj ją poprzez
`rsync` / pamięć obiektową):

```bash
# Agent CI A, uruchomiony o 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agent CI B, uruchomiony o 09:05 dla tej samej gałęzi:
#   twierdzenie 137 → SKIP (trafienie z przebiegu agenta A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Wzorzec współdzielonego katalogu głównego działa dla każdego zaplecza
przechowywania udostępniającego katalog POSIX (dysk lokalny, NFS, ZFS, EFS).
Do buforowania weryfikacji opartego na magazynie obiektowym lub Redis służy
oddzielna warstwa pamięci podręcznej `verum verify --distributed-cache URL`
(`[verify].distributed_cache`).

## Polityki unieważniania pamięci podręcznej {#cache-invalidation-policies}

Pamięć podręczna unieważnia wpisy automatycznie — nie ma ręcznego etapu
wykrywania „przestarzałych wpisów”. Cztery wyzwalacze unieważnienia:

1. **Rozbieżność wersji jądra** — każdy wpis, którego zapisane pole
   `kernel_version` różni się od uruchomionego jądra, jest traktowany jako
   `Recheck`. Modyfikacje reguł jądra podbijają wersję, więc użytkownicy
   automatycznie weryfikują ponownie po aktualizacji łańcucha narzędzi.
2. **Niezgodność odcisku** — każda zmiana sygnatury twierdzenia, ciała dowodu
   lub zbioru cytowań daje nowy odcisk.
3. **Poprzednie niepowodzenie** — zapisany werdykt `Failed` jest uruchamiany
   ponownie przy każdym sprawdzeniu. Jest to zamierzone: jądro mogło poznać
   nowe reguły zamykające uprzednio otwarty obowiązek dowodowy; nie chcesz
   nadal zakładać porażki, skoro łańcuch narzędzi poszedł naprzód.
4. **Ręczne `clear`** — polecenie `verum cache-closure clear` usuwa wszystkie
   wpisy; przydatne przed testowaniem wydajności czystej kompilacji.

## Odsyłacze {#cross-references}

- **[Weryfikacja → przepływ pracy CLI](/pl/docs/verification/cli-workflow)**
  — pełna macierz flag polecenia `verum verify`, w tym integracja z
  `--closure-cache`.
- **[Architektura → kompilacja przyrostowa](/pl/docs/architecture/incremental-compilation)**
  — szerszy potok kompilacji przyrostowej (pamięć podręczna kompilacji, pamięć
  podręczna VBC, pamięć podręczna dowodów).
- **[Generator auto-paper](/pl/docs/tooling/auto-paper)** — każde
  wyrenderowane twierdzenie niesie ten sam skrót domknięcia na potrzeby
  koperty odtwarzalności.

---
sidebar_position: 10
title: "id — unikalne identyfikatory"
description: "Generatory, parsery oraz wskazówki wyboru dla identyfikatorów UUID (v4 i v7), ULID, NanoID oraz 64-bitowych Snowflake."
status: partial
status_detail: "Zestawy parsowania, układu, implementacji protokołów (Eq/Ord/Clone/Display/Debug) i generatorów UUID, ULID, NanoID oraz Snowflake mają częściowe pokrycie w interpreterze w core-tests/base/{uuid,ulid,nanoid,snowflake} oraz we wszystkich zestawach core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; parytet natywnego AOT pozostaje śledzony."
locale: "pl"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/pl/docs/stdlib/id"
---

# `core.id` — Unikalne identyfikatory {#core-id-unique-identifiers}

`core.id` dostarcza cztery generatory identyfikatorów w **Pierścieniu 2 (data)**:
UUID zgodne z RFC 9562 (`uuid`), ULID w kodowaniu Crockford Base32 (`ulid`),
bezpieczne w URL NanoID (`nanoid`) oraz 64-bitowe identyfikatory Snowflake
(`snowflake`).

`core.id` **nie posiada reeksportów w katalogu głównym** — zawsze montuj z
konkretnego podmodułu (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` lub
`core.id.snowflake`).

## Wybór formatu identyfikatora {#choosing-an-identifier-format}

| Moduł | Rozmiar | Postać kanoniczna | Uporządkowane czasowo | Źródło entropii | Koordynacja | Najlepsze zastosowanie |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bitów | 36 znaków (`8-4-4-4-12` hex) | Nie | CSPRNG OS (122 bity) | Brak | Interoperacyjność międzysystemowa, gdzie czas utworzenia musi pozostać ukryty. |
| `core.id.uuid` (v7) | 128 bitów | 36 znaków (`8-4-4-4-12` hex) | Tak (ms + 12-bitowy licznik atomowy) | CSPRNG OS (62 bity) | Brak | Klucze główne relacyjnych baz danych (lokalność B-drzew) i zgodność z RFC 9562. |
| `core.id.ulid` | 128 bitów | 26 znaków (Crockford Base32) | Tak (48-bitowy ms) | CSPRNG OS (80 bitów) | Brak | Zwarte, bezpieczne w URL, wygodne do kopiowania klucze sortowane czasowo. |
| `core.id.nanoid` | Konfigurowalny (domyślnie ~126 bitów) | 21 znaków (`A-Za-z0-9_-` domyślnie) | Nie | CSPRNG OS (próbkowanie z odrzuceniem) | Brak | Krótkie identyfikatory URL (slugi), publiczne tokeny zasobów, własne alfabety. |
| `core.id.snowflake` | 64 bity | 64-bitowa liczba całkowita bez znaku | Tak (41-bitowy ms + 12-bitowa sekwencja) | **Brak** (zegar + worker + sekwencja) | Unikalne `worker_id` (`0..=1023`) na węzeł | Kompaktowe 8-bajtowe całkowitoliczbowe klucze główne i klucze partycji w shardowanych flotach. |

## Szybki start {#quick-start}

Wygeneruj monotoniczne identyfikatory UUIDv7 zgodne z RFC 9562 i wykonaj pełną konwersję w obie strony (round-trip) ich kanonicznych reprezentacji tekstowych obok deterministycznych identyfikatorów ULID w kodowaniu Crockford Base32:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — identyfikatory UUID (RFC 9562) {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` generuje, formatuje, parsuje i porządkuje 128-bitowe UUID.
`Uuid` przechowuje prywatnie dwie 64-bitowe połówki oraz implementuje `Clone`,
`PartialEq`, `Eq`, `Ord` (porządek leksykograficzny po 16 bajtach w sieciowym
porządku big-endian), `Display` (kanoniczny zapis szesnastkowy `8-4-4-4-12`
małymi literami) oraz `Debug`.

- **Wersja 4 (`Uuid.new_v4` / `v4`):** 122 bity entropii z CSPRNG systemu
  operacyjnego oraz bity wersji (`0b0100`) i wariantu (`0b10`) z RFC 9562.
- **Wersja 7 (`Uuid.new_v7` / `v7`):** 48-bitowy uniksowy znacznik czasu w
  milisekundach (z `SystemTime.now()`), 4-bitowa wersja (`0b0111`), **12-bitowy
  ogólnoprocesowy atomowy licznik monotoniczny** (`rand_a`, zgodnie z RFC 9562
  §6.2 Metoda 1), 2-bitowy wariant (`0b10`) oraz 62 losowe bity CSPRNG
  (`rand_b`). Identyfikatory wygenerowane w tej samej milisekundzie zachowują
  kolejność tworzenia; jeśli zegar ścienny cofnie się, zapamiętana milisekunda
  pozostaje stała i licznik rośnie, aż zegar ją dogoni. Przy >4096
  identyfikatorach v7 w jednej milisekundzie generator ponownie odczytuje zegar
  i czeka na następną milisekundę zamiast zużywać bity `rand_b`.

### Dokumentacja API UUID {#uuid-api-reference}

| Element | Sygnatura | Opis |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Generuje losowy UUID v4 za pomocą `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Generuje uporządkowany czasowo, monotoniczny w obrębie milisekundy UUID v7. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Zwraca wyzerowany UUID (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Zwraca maksymalny UUID ze wszystkimi bitami równymi jeden (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Sprawdza, czy wszystkie 128 bitów ma wartość zero (`nil`) albo jeden (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Tworzy z 16 bajtów w kolejności big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Parsuje kanoniczny 36-znakowy zapis szesnastkowy z myślnikami (wielkie lub małe litery). Wymaga `-` na przesunięciach bajtowych 8, 13, 18 i 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Odczytuje 4-bitową ćwierćbajtową wartość wersji (`0..=15`; `4` dla v4, `7` dla v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializuje do 16 bajtów w kolejności big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Formatuje jako kanoniczny zapis szesnastkowy `8-4-4-4-12` małymi literami z myślnikami. |
| `UuidError` | `{ position: Int, message: Text }` (pola prywatne) | Błąd parsowania implementujący `Display`, `Debug`, `PartialEq` oraz `Eq`. |

### Przykład UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Porządek leksykograficzny bajtów: 0x7f... sortuje się przed 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — identyfikatory ULID w kodowaniu Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

ULID pakuje 48-bitowy uniksowy znacznik czasu w milisekundach oraz następujące
po nim 80 bitów losowości z CSPRNG systemu operacyjnego w 128 bitów,
renderowanych jako 26 wielkich znaków Crockford Base32 (`0-9`, `A-Z` z
wyłączeniem `I`, `L`, `O`, `U`).

`Ulid.parse` i `parse` akceptują dane wejściowe Crockford Base32 bez
rozróżniania wielkości liter oraz mapują aliasy `I`/`L` na `1`, a `O` na `0`.
Pierwsza cyfra musi dekodować się na wartość z zakresu `0..=7`; wartości
`8..=31` przekraczają 128 bitów i zwracają `UlidError.Overflow` zgodnie ze
[specyfikacją ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Dokumentacja API ULID {#ulid-api-reference}

| Element | Sygnatura | Opis |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Kanoniczny 32-bajtowy alfabet Crockford Base32. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Generuje świeży ULID z `SystemTime.now()` oraz 10 bajtów z CSPRNG OS. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Dekoduje 26-znakowy napis Crockford Base32. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Konstruuje z jawnego 48-bitowego znacznika czasu i 10-bajtowego ładunku losowego. Panikuje, jeśli `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Deterministyczny konstruktor testowy umieszczający 8 bajtów little-endian `rand_seed` w pierwszych 8 losowych bajtach (ostatnie 2 bajty zerowe). |
| `from_parts` *(wolna funkcja)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias wolnej funkcji dla `Ulid.from_parts_seeded` (przycinający ujemne wejścia do `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Zwraca wyzerowany ULID (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Zwraca `true` wtedy i tylko wtedy, gdy wszystkie 128 bitów ma wartość zero. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Tworzy z 16 bajtów w kolejności big-endian (6-bajtowy znacznik czasu + 10-bajtowa losowość). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializuje do 16 bajtów w kolejności big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Odczytuje 48-bitowy uniksowy znacznik czasu w milisekundach. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Formatuje jako 26 wielkich znaków Crockford Base32 (używane również przez `Display`). |
| `UlidError` | `InvalidLength(Int)` lub `InvalidCharacter(Byte)` lub `Overflow` | Błąd parsowania implementujący `Display`, `Debug`, `PartialEq` oraz `Eq`. |

`Ulid` implementuje `Clone`, `PartialEq`, `Eq`, `Ord` (leksykograficzny 128-bitowy porządek big-endian zgodny z Crockford Base32), `Display` oraz `Debug`.

:::caution{title="Ulid.from_parts a wolna funkcja from_parts"}
Metoda statyczna `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])`
przyjmuje jawną 10-bajtową tablicę losową, podczas gdy wolna funkcja
`core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` deleguje do
`Ulid.from_parts_seeded`.
:::

### Przykład ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Deterministyczny przypadek testowy przez wolną funkcję z ziarnem:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — kompaktowe identyfikatory bezpieczne w URL {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` generuje krótkie losowe napisy przy użyciu nieobciążonego
próbkowania z odrzuceniem za pomocą maski bitowej będącej potęgą dwójki nad
bajtami z CSPRNG systemu operacyjnego (`core.sys.common.random_bytes`).
Domyślny 21-znakowy alfabet bezpieczny dla URL (`A-Z`, `a-z`, `0-9`, `_`, `-`)
zapewnia 126 bitów entropii.

### Dokumentacja API NanoID {#nanoid-api-reference}

| Element | Sygnatura | Opis |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Domyślna długość (21 znaków = 126 bitów nad 64 symbolami). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Domyślny alfabet bezpieczny dla URL (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Alias referencyjny do `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Generuje 21-znakowy identyfikator bezpieczny w URL. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Generuje `n`-znakowy identyfikator bezpieczny w URL. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Losuje równomiernie `n` skalarów Unicode z alfabetu UTF-8 liczącego do 256 skalarów (maksymalnie 1024 surowe bajty). |

**Reguły walidacji alfabetu:**

- Pusty `alphabet` lub `n <= 0` zwraca pusty `Text` bez żądania entropii.
- Nieprawidłowy UTF-8, surowa długość bajtowa powyżej `1024` lub ponad `256`
  skalarów Unicode powodują panikę przed pobraniem entropii.
- Każda wylosowana pozycja emituje jeden kompletny skalar Unicode; na przykład
  `generate_with_alphabet("é".as_bytes(), 4)` zwraca `"éééé"`.

### Przykład NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64-bitowe identyfikatory uporządkowane czasowo {#core-id-snowflake-64-bit-time-ordered-ids}

Identyfikator Snowflake pakuje trzy pola bez znaku w dodatnią 64-bitową liczbę
całkowitą przy użyciu **zerowej losowej entropii**:

```text
bit 63      : 0 (zawsze nieujemny przy odczycie jako Int64 ze znakiem)
bity 62..22 : 41-bitowe przesunięcie w milisekundach od skonfigurowanego epoch_ms (~69,7 roku)
bity 21..12 : 10-bitowy worker_id (0..=1023)
bity 11..0  : 12-bitowa sekwencja na milisekundę (0..=4095)
```

Jeśli zegar systemowy cofnie się (`now_ms < last_ts_ms`), `next_id` zwraca
`SnowflakeError.ClockRegressed(delta_ms)` zamiast wyemitować niemonotoniczny
identyfikator. Jeśli zegar systemowy wyprzedza skonfigurowaną epokę wstecz
(`now_ms < epoch_ms`), `next_id` zwraca `SnowflakeError.ClockBeforeEpoch(delta_ms)`.
Gdy wszystkie 4096 miejsc sekwencji w jednej milisekundzie zostaną zużyte,
`next_id` aktywnie czeka (busy-spin) do kolejnego tyknięcia milisekundowego.

### Dokumentacja API Snowflake {#snowflake-api-reference}

| Element | Sygnatura / Wartość | Opis |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Szerokości bitowe pól identyfikatora workera i sekwencji. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Domknięte górne granice dla identyfikatora workera i sekwencji na ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Przesunięcia bitowe w obrębie 64-bitowego identyfikatora. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Domyślna epoka Twittera (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Tworzy generator z własną epoką; odrzuca `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Tworzy przy użyciu `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Emituje kolejny ściśle rosnący 64-bitowy identyfikator. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Odczytuje powiązany identyfikator workera lub epokę generatora. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Rozkłada 64-bitowy identyfikator na znacznik czasu, identyfikator workera i sekwencję. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Zdekodowany widok tylko do odczytu (pola prywatne; implementuje `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` lub `ClockRegressed(UInt64)` lub `ClockBeforeEpoch(UInt64)` | Typ błędu implementujący `Display`, `Debug`, `PartialEq` oraz `Eq`. |

### Przykład Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Granica bezpieczeństwa: identyfikator nie jest sekretem {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Źródła entropii i wyciek informacji"}
- `uuid`, `ulid` i `nanoid` pobierają losowe bajty bezpośrednio z CSPRNG systemu operacyjnego poprzez `core.sys.common.random_bytes` i **panikują**, jeśli entropia jądra jest niedostępna, zamiast emitować identyfikatory o zerowej entropii.
- `snowflake` pobiera **zero losowej entropii** — jego wynik jest całkowicie wyznaczony przez czas zegara ściennego, identyfikator workera oraz numer sekwencyjny.
- `uuid` v7, `ulid` i `snowflake` celowo osadzają znaczniki czasu utworzenia; każdy posiadający taki identyfikator może odczytać, kiedy został wydany (a dla `snowflake` także wywnioskować topologię workerów i tempo generowania).
- Nie używaj żadnego formatu z `core.id` jako klucza kryptograficznego, kodu MAC ani sekretu resetu hasła. Dla materiału sekretnego użyj [`core.random.secure`](/pl/docs/stdlib/random), dla adresowania zawartością [`core.hash`](/pl/docs/stdlib/hash), a dla uwierzytelnionych znaczników [`core.mac`](/pl/docs/stdlib/mac).
:::

## Status poszczególnych modułów {#per-module-status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) oraz [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, porządkowanie oraz generowanie v4/v7 pokryte w interpreterze. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) oraz [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — interpreter obejmuje generowanie, formatowanie, parsowanie, `nil`/`from_bytes`/`to_bytes` oraz `Clone`/`Eq`/`Ord`/`Display`/`Debug`; parytet natywnego AOT dla argumentów tablic o stałym rozmiarze pozostaje śledzony. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — obejmuje domyślny alfabet bezpieczny dla URL, własną długość oraz walidację alfabetu UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne obejmują walidację `Snowflake.new`, stałe układu, `SnowflakeError`, tożsamość parse/build oraz akcesory `SnowflakeParts`. |

## Zobacz także {#see-also}

- [`core.random`](/pl/docs/stdlib/random) — bajty CSPRNG systemu operacyjnego (`secure`) a powtarzalne PRNG (`deterministic`).
- [`core.hash`](/pl/docs/stdlib/hash) — kryptograficzne i szybkie haszowanie do adresowania zawartością.
- [`core.mac`](/pl/docs/stdlib/mac) — kluczowane kody uwierzytelniania wiadomości.
- [`core.time`](/pl/docs/stdlib/time) — czas zegara ściennego `SystemTime` oraz monotoniczny `Instant`.

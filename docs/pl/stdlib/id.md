---
sidebar_position: 10
title: "id — unikalne identyfikatory"
description: "UUID, ULID, NanoID i Snowflake. Nie są prymitywami języka — odczytują zegar i pobierają entropię."
status: partial
locale: "pl"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/pl/docs/stdlib/id"
---

# `core.id` — unikalne identyfikatory {#core-id-unique-identifiers}

Generatory identyfikatorów, które nie mogą kolidować.

Znajdowały się one w `core/base/`, dopóki reguła pierścieni biblioteki
standardowej nie wymusiła rozdziału: `base` stanowi pierścień 0, czyli
własny słownik języka, podczas gdy te moduły montują
`core.time.system_time` (pierścień 2). Moduł `core.base.snowflake`
sugerował tym samym, że identyfikator Snowflake jest prymitywem JĘZYKA,
na równi z `Maybe` i `Result`. Nie jest — składa się ze znacznika czasu,
identyfikatora maszyny oraz numeru sekwencyjnego.

| moduł | postać |
|---|---|
| `core.id.uuid` | identyfikatory UUID zgodne z RFC 9562 |
| `core.id.ulid` | sortowalne leksykograficznie, z prefiksem czasu (Crockford base32) |
| `core.id.nanoid` | krótkie, bezpieczne w URL, wyłącznie z entropii — 21 znaków, 126 bitów |
| `core.id.snowflake` | 64-bitowe: znacznik czasu + maszyna + sekwencja |

## Alfabety NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` przyjmuje wycinek bajtów UTF-8
zawierający do 256 symboli. Każdy wylosowany symbol to jeden pełny skalar
Unicode. Dla alfabetu `é` i żądanej długości 4 wynikiem jest `éééé`.
Błędnie zakodowany lub zbyt duży alfabet wywołuje panikę przed pobraniem
entropii przez generator. Pusty alfabet lub niedodatnia żądana długość
zwraca pusty tekst.

## Format tekstowy ULID {#ulid-text-format}

`Ulid.parse` oraz `parse` odczytują te same 26 cyfr w kodowaniu Crockford
Base32. Obie funkcje akceptują małe litery na wejściu oraz aliasy `I` i `L`
dla `1`, a `O` dla `0`. Pierwsza cyfra musi dekodować się do wartości od 0
do 7. Większa wartość zwraca `UlidError.Overflow`. Formater emituje wielkie
litery ze znacznikiem czasu, po którym następuje wszystkie dziesięć bajtów
entropii w kolejności sieciowej. [Specyfikacja ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Porządkowanie UUID {#uuid-ordering}

Typ `Uuid` implementuje protokoły `Clone`, `Eq` oraz `Ord`. Porównanie
bada 16 bajtów w kolejności sieciowej leksykograficznie. Na przykład
`7fffffff-ffff-ffff-ffff-ffffffffffff` sortuje się przed
`80000000-0000-0000-0000-000000000000`. Ten sam porządek obowiązuje,
gdy identyfikatory UUID oznaczają źródła w zbiorze GTID MySQL.

## Dekodowanie Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` dekoduje 64-bitowy identyfikator Snowflake do
wartości `SnowflakeParts`, której pola są prywatne. Wywołujący sprawdzają
zdekodowane składowe poprzez publiczne akcesory tylko do odczytu:
`parts.timestamp_ms()`, `parts.worker_id()` oraz `parts.sequence()`;
bezpośredni odczyt lub modyfikacja pól kończy się błędem sprawdzania
widoczności (`E202`). Typ `SnowflakeParts` implementuje `PartialEq`, `Eq`
oraz `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Identyfikator to nie tajemnica {#an-identifier-is-not-a-secret}

Wszystkie cztery moduły korzystają z [`core.random.secure`](/pl/docs/stdlib/random),
więc źródło entropii jest kryptograficznie poprawne. Jest to jednak cecha
GENERATORA, a nie formatu: `ulid` i `snowflake` z założenia zawierają
znacznik czasu i ujawniają czas swojego utworzenia każdemu posiadaczowi.
Jeśli potrzebujesz wartości, której obserwator nie powiąże z czasem ani
źródłem, `nanoid` nie niesie żadnej struktury — albo wylosuj bajty
samodzielnie.

Żaden z tych typów nie jest skrótem kryptograficznym. Do adresowania
treścią zobacz [`core.hash.crypto`](/pl/docs/stdlib/hash); do znaczników
uwierzytelnianych kluczem zobacz [`core.mac`](/pl/docs/stdlib/mac).

## Status poszczególnych modułów {#per-module-status}

| plik | status | szczegóły |
|---|---|---|
| `uuid.vr` | **częściowy** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` i `Uuid.from_bytes` są stabilne. |
| `ulid.vr` | **częściowy** | `Ulid.new()`, `Ulid.now()` i `generate()` odczytują zegar systemowy oraz dziesięć bajtów entropii z systemu operacyjnego. Błąd entropii przerywa generowanie. Interpreter obsługuje generowanie, formatowanie, parsowanie oraz jawne tworzenie ze składowych. Kompilacja natywna argumentu tablicy o stałym rozmiarze w `Ulid.from_parts` wymaga wsparcia dla sposobu przekazywania tego argumentu. [Testy zgodności ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **częściowy** | [Testy NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) pokrywają domyślny alfabet bezpieczny w URL i domyślną długość. Generator niestandardowy weryfikuje alfabet UTF-8 i losuje po jednym znaku na każdą pozycję wyjściową. |
| `snowflake.vr` | **częściowy** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — zestawy testów jednostkowych, własności, integracyjnych i regresyjnych przechodzą zarówno w interpreterze, jak i w natywnym AOT. Pokryte zachowania obejmują walidację `Snowflake.new`, stałe układu bitowego, warianty `SnowflakeError` i ich równość, tożsamość parsowania i składania oraz akcesory tylko do odczytu i równość dla `SnowflakeParts`. |

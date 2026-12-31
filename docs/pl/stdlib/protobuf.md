---
sidebar_position: 36
title: "core.protobuf — kodek formatu binarnego Protocol Buffers"
description: "Niskopoziomowy koder formatu binarnego Protocol Buffers i strumieniowy dekoder ProtobufCursor z prymitywami varint, ZigZag, stałej szerokości oraz ograniczonymi polami o określonej długości."
status: partial
status_detail: "core-tests/protobuf/wire ma status stable, a core-tests/protobuf/error ma pokrycie partial w interpreterze; pełny parytet natywnego AOT pozostaje śledzony."
locale: "pl"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/pl/docs/stdlib/protobuf"
---

# `core.protobuf` — kodek formatu binarnego Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` dostarcza niskopoziomowy koder oraz strumieniowy dekoder dla [formatu binarnego Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) na poziomie **Ring 5 (domain)**. Udostępnia prymitywy przewodowe potrzebne do budowania kopert gRPC/Connect, współpracy z zewnętrznymi usługami protobuf lub ramkowania własnych protokołów binarnych bez wciągania generowania kodu.

Generowanie kodu na podstawie schematów `.proto` celowo znajduje się poza tym modułem — komponuj `core.protobuf` bezpośrednio ze zwykłymi typami Verum.

## Szybki start: kodowanie i dekodowanie komunikatu {#quick-start}

Ten przykład koduje komunikat z polami varint, liczbą całkowitą ze znakiem ZigZag, tekstem oraz fixed64, a następnie dekoduje go za pomocą `Cursor` (reeksportowany alias dla `ProtobufCursor`), pomijając nieznane pola:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Wybór prymitywu przewodowego protobuf {#choosing-a-protobuf-primitive}

| Potrzeba | Prymityw przewodowy | Uwagi |
| --- | --- | --- |
| Liczby całkowite nieujemne, wartości logiczne i wyliczenia (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Kompaktowy varint w podstawie 128 (1–10 bajtów); unikaj przy częstych liczbach ujemnych |
| Liczby całkowite ze znakiem, w których częste są wartości ujemne (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Stosuje kodowanie ZigZag, dzięki czemu `-1`, `-2`, ... zajmują 1 bajt zamiast 10 |
| Skróty o stałej szerokości 32/64-bitowe, zbiory bitów (bitsety) lub liczby zmiennoprzecinkowe IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Stały 4- lub 8-bajtowy układ little-endian (`WireType.Fixed32` / `WireType.Fixed64`) |
| Napisy UTF-8, bloby bajtów, zagnieżdżone komunikaty lub upakowane pola powtarzalne | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Ładunek z prefiksem długości ograniczony przy dekodowaniu przez `MAX_LENGTH_DELIM` |
| Dekodowanie zgodne w przód z nieznanymi polami | `cursor.skip(wire_type)` | Pomija nierozpoznane numery pól; odrzuca przestarzałe grupy proto2 błędem `UnsupportedGroup` |
| Czytelne dla człowieka pliki konfiguracyjne lub ładunki JSON/Base64/hex | [`core.configuration`](/pl/docs/stdlib/configuration) / [`core.encoding`](/pl/docs/stdlib/encoding) | Wybieraj kodeki tekstowe/konfiguracyjne, gdy czytelność bez schematu jest ważniejsza niż kompaktowość binarnego formatu przewodowego |

## Układ modułu {#module-layout}

| Moduł | Eksporty |
| --- | --- |
| `core.protobuf` | Reeksporty główne: `WireType`, `Cursor` (alias dla `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Moduł definiujący `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** oraz wszystkie funkcje kodera/dekodera. |
| `core.protobuf.error` | `ProtobufError` oraz `DecodeResult<T> is Result<T, ProtobufError>`. |

## Typy binarne i znaczniki {#wire-types-and-tags}

`WireType` modeluje cztery aktywne typy przewodowe protobuf i jawnie odrzuca przestarzałe znaczniki grup proto2 (`3` i `4`):

| Wartość binarna | Wariant `WireType` | Typy pól protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, zagnieżdżony komunikat, upakowane pole powtarzalne |
| `3`, `4` | *(odrzucane)* | Przestarzałe start/koniec grupy proto2 — `WireType.from_u8` zwraca `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(odrzucane)* | `WireType.from_u8` zwraca `ProtobufError.InvalidWireType(b)` |

Metody i pomocniki znaczników:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — oblicza `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — emituje `tag_value` jako varint

Numer pola `0` jest zarezerwowany przez specyfikację protobuf; `read_tag` odrzuca go z błędem `ProtobufError.InvalidFieldNumber(0)`.

## API kodera {#encoder-api}

Wszystkie kodery dopisują bajty little-endian do `out: &mut List<Byte>`:

| Funkcja | Sygnatura | Kodowanie przewodowe |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Liczba varint bez znaku o podstawie 128 (1–10 bajtów). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32-bitowy ZigZag + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64-bitowy ZigZag + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4-bajtowa liczba całkowita little-endian. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8-bajtowa liczba całkowita little-endian. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Wzorzec bitowy IEEE 754 `f32` przez `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Wzorzec bitowy IEEE 754 `f64` przez `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` lub `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Długość w bajtach jako varint + surowe bajty UTF-8. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Długość w bajtach jako varint + surowe bajty. |

Eksportowane są również czyste funkcje pomocnicze konwersji ZigZag:

- `encode_zigzag_32(n: Int32) -> UInt32` oraz `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` oraz `decode_zigzag_64(n: UInt64) -> Int64`

## Bezstanowe funkcje dekodera {#stateless-decoder-functions}

Każdy niskopoziomowy dekoder przyjmuje `buf: &[Byte]` oraz przesunięcie bajtowe `pos: Int`, zwracając `Result<(T, Int), ProtobufError>` ze zdekodowaną wartością i zaktualizowaną pozycją kursora:

| Funkcja | Sygnatura | Walidacja |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Ograniczone do 10 bajtów; odrzuca bity przepełnienia w 10. bajcie (`(b & 0x7F) > 1`) z błędem `ProtobufError.VarintOverflow`, aby niekanoniczne kodowania nie mogły aliasować wartości `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32-bitowe dekodowanie ZigZag. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64-bitowe dekodowanie ZigZag. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4-bajtowy odczyt little-endian; `UnexpectedEof`, jeśli pozostały mniej niż 4 bajty. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8-bajtowy odczyt little-endian; `UnexpectedEof`, jeśli pozostało mniej niż 8 bajtów. |

:::note{title="Brak jeszcze funkcji pomocniczych read_float32 / read_float64"}
`core.protobuf.wire` dostarcza `write_float32` i `write_float64`, ale pasujące czytniki `read_float32` i `read_float64` nie są obecnie udostępniane. Dekoduj pola float/double IEEE 754 przez odczyt surowego wzorca bitowego za pomocą `read_fixed32` lub `read_fixed64` (albo `Cursor.read_fixed32` / `Cursor.read_fixed64`) i konwersję bitów w kodzie wywołującego.
:::

## Czytnik strumieniowy — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (reeksportowany w `core.protobuf` jako `Cursor`) posiada skopiowany bufor `buf: List<Byte>` i śledzi `pos: Int`. **Zarówno `buf`, jak i `pos` są prywatne** — badaj postęp kursora przez `position()` i `at_end()` oraz odczytuj zagnieżdżone wycinki przez `read_length_delim_view()`.

```verum
// Zdefiniowane w core.protobuf.wire (pola są prywatne):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Kopiuje `buf` do wewnętrznej `List<Byte>` (`List.from_slice(buf)`), zaczynając od `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true`, gdy `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Bieżące przesunięcie bajtowe od początku bufora. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Dekoduje varint znacznika, waliduje typ przewodowy, odrzuca numer pola `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Odczytuje 64-bitowy varint bez znaku. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Odczytuje varint ze znakiem ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Odczytuje 4- lub 8-bajtową liczbę całkowitą little-endian. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Odczytuje varint (`0` to `false`, niezerowa to `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Waliduje długość względem `MAX_LENGTH_DELIM` i granic bufora, przesuwa `pos` i zwraca przesunięcia `(start, len)` bez alokacji kopii. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Odczytuje wycinek o określonej długości i waliduje UTF-8 (`InvalidUtf8` przy błędnych bajtach). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Odczytuje wycinek o określonej długości do posiadanej na własność `List<Byte>`. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Przechodzi poza jedno pole podanego typu przewodowego. |

### Limit bezpieczeństwa wrogiego wejścia (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` wynosi **`32 * 1024 * 1024`** (32 MiB) i musi być montowane z `core.protobuf.wire` (nie jest reeksportowane w korzeniu `core.protobuf`). `read_length_delim_view` broni się przed atakami OOM i przepełnienia liczb całkowitych w trzech warstwach:

1. Odrzuca długości przewodowe przekraczające `Int.MAX` (zwraca `LengthTooLarge` z `declared: -1` i `limit: MAX_LENGTH_DELIM`).
2. Odrzuca długości przewodowe przekraczające `MAX_LENGTH_DELIM` przed jakąkolwiek alokacją (zwraca `LengthTooLarge`).
3. Sprawdza `pos + len` pod kątem zawinięcia oraz granic bufora (zwraca `InvalidLength`).

## Komunikaty zagnieżdżone i przekazywanie nieznanych pól {#embedded-messages-and-unknown-field-forwarding}

Ponieważ pola bufora i przesunięcia w `ProtobufCursor` są prywatne, przechowuj oryginalny wycinek `wire: &[Byte]` obok `cursor` podczas dekodowania zagnieżdżonych komunikatów lub zachowywania nieznanych pól bajt po bajcie:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Dekoduje zagnieżdżony komunikat o określonej długości bez uprzedniego kopiowania wycinka.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Przekazuje nieznane pole dosłownie do wychodzącego bufora protobuf.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Model błędów {#error-model}

`ProtobufError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`, a `DecodeResult<T>` to `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Wariant | Ładunek | Kiedy zwracany |
| --- | --- | --- |
| `UnexpectedEof` | *(brak)* | Wejście skończyło się w środku znacznika, varint lub pola stałego. |
| `VarintOverflow` | *(brak)* | Varint przekroczył 10 bajtów lub niósł nieprawidłowe starsze bity w 10. bajcie. |
| `InvalidWireType` | `(UInt8)` | Młodsze 3 bity znacznika znalazły się poza `{0, 1, 2, 3, 4, 5}` (dokładnie `6` lub `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | Ładunek o określonej długości wykracza poza pozostałe bajty bufora. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | Zadeklarowana długość przekracza `MAX_LENGTH_DELIM` (32 MiB) lub `Int.MAX`. |
| `InvalidUtf8` | *(brak)* | `read_string` napotkało nieprawidłowe bajty UTF-8. |
| `InvalidFieldNumber` | `(UInt64)` | Znacznik zdekodował się do zastrzeżonego numeru pola `0`. |
| `UnsupportedGroup` | *(brak)* | Przestarzały typ przewodowy grupy proto2 `3` lub `4`. |

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Wyłącznie reeksporty główne. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — warianty `ProtobufError`, macierz równości, `Display` oraz `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, kanoniczne 10-bajtowe varinty, ZigZag, pola stałej szerokości, `ProtobufCursor`, `MAX_LENGTH_DELIM` i `skip` w interpreterze. |

## Zobacz też {#see-also}

- [`core.encoding`](/pl/docs/stdlib/encoding) — JSON, Base64, hex oraz samodzielne kodeki varint.
- [`core.net` / HTTP/2](/pl/docs/stdlib/http2) — ramkowanie HTTP/2 używane pod spodem gRPC i Connect.
- [`core.compress`](/pl/docs/stdlib/compress) — kompresja komunikatów gzip i Zstd.

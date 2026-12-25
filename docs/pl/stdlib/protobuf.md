---
title: "core.protobuf — kodek formatu binarnego Protocol Buffers"
description: "Niskopoziomowy koder i dekoder dla kanonicznego formatu binarnego Protocol Buffers (google.protobuf). Kodowanie znaczników (tag), varint, wartości stałoprzecinkowych i pól o określonej długości ze strumieniowym czytnikiem Cursor oraz pomocnikami widoków bez kopiowania."
status: regression-only
locale: "pl"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/pl/docs/stdlib/protobuf"
---

# `core.protobuf` — kodek formatu binarnego Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Niskopoziomowy koder / dekoder dla kanonicznego formatu binarnego (wire format) Protocol Buffers. Wystarczający do ręcznego budowania układów komunikatów dla klientów i serwerów gRPC lub Connect, integracji z zewnętrznymi usługami obsługującymi protobuf oraz implementacji niestandardowych protokołów binarnych wykorzystujących słownictwo ramkowania opartego na `varint` i długości pola.

Ten moduł nie zapewnia generowania kodu na podstawie schematów z plików `.proto`; `core.protobuf` celowo pozostaje na warstwie binarnej, aby wywołujący mogli komponować go z dowolnymi algebraicznymi typami danych (ADT).

## Zgodność ze specyfikacją {#spec-alignment}

| Zagadnienie | Autorytatywne źródło |
|---------|-----------|
| Format binarny (wire format) | [Specyfikacja formatu binarnego Google Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) |
| Kodowanie varint | Little-endian o podstawie 128; MSB = bit kontynuacji |
| Kodowanie ZigZag dla liczb ze znakiem | `(n << 1) ^ (n >> 31)` (32-bitowe), `(n << 1) ^ (n >> 63)` (64-bitowe) |
| Fixed32 / Fixed64 | IEEE 754 `bitcast` dla `float` / `double`; porządek little-endian |
| Pola o określonej długości (length-delimited) | Prefiks długości w formacie varint, a następnie `len` surowych bajtów |
| Typy binarne grup (3, 4) | Odrzucane — wyłącznie w proto2, wycofane przez specyfikację |

## Struktura modułu {#module-layout}

| Podmoduł | Przeznaczenie |
|-----------|---------|
| `core.protobuf.wire` | `WireType`, kodeki varint / ZigZag / fixed / length-delimited, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Typy binarne (wire types) {#wire-types}

| Wartość binarna | Wariant | Zastosowanie |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, osadzony komunikat, spakowane pola powtarzalne (`packed repeat`) |
| 3 | *(brak wariantu — odrzucane)* | początek grupy proto2; `WireType` go nie modeluje, a `WireType.from_u8` zwraca `ProtobufError.UnsupportedGroup` |
| 4 | *(brak wariantu — odrzucane)* | koniec grupy proto2; jak wyżej |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Kodowanie znaczników (tag) {#tag-encoding}

Znacznik (tag) to wartość varint równa `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Numer pola `0` jest zarezerwowany (dekodowanie odrzuca go z błędem `ProtobufError.InvalidFieldNumber(0)`).

## Interfejs API kodera {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Reguły:

- `write_string` / `write_bytes` poprzedzają dane prefiksem długości w formacie varint, a następnie dopisują surowe bajty (bez ponownej walidacji UTF-8 przy zapisie — typ `Text` gwarantuje poprawność UTF-8 przez konstrukcję).
- `write_float32` / `write_float64` zapisują wzorzec bitowy IEEE 754 poprzez `to_bits` + `write_fixed32 / _64` — bez aliasowania i bez konwersji okrężnej przez `Text`.
- Budowanie całego komunikatu polega ściśle na zapisie znacznika, a po nim ładunku danych:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Kodowanie ZigZag dla liczb ze znakiem w varint {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Implementowane przez cztery czyste funkcje pomocnicze:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

Funkcje `write_sint32` / `write_sint64` łączą `encode_zigzag_*` z `write_varint`; `read_sint32` / `read_sint64` wykonują złożenie odwrotne.

## Interfejs API dekodera (niskopoziomowy) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Każda z nich zwraca parę `(decoded_value, new_pos)`, dzięki czemu wywołujący mogą łączyć kolejne odczyty z tego samego bufora bez ręcznego zarządzania zmienną pozycji. Różnica `new_pos - pos` to liczba odczytanych bajtów.

## Czytnik strumieniowy — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // przekazywanie nieznanych pól dalej
    }
}
```

Przegląd metod `Cursor`:

| Metoda | Zwracana wartość |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | zdekodowana liczba całkowita |
| `read_fixed32` / `read_fixed64` | zdekodowana w porządku little-endian |
| `read_bool()` | `Bool` z wartości varint (`0` ↔ `false`, niezerowa ↔ `true`) |
| `read_string()` | zwalidowany pod kątem UTF-8 obiekt `Text` (zwraca `InvalidUtf8` przy błędnych danych) |
| `read_bytes()` | posiadana lista `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — widok w `buf` bez kopiowania (zero-copy) |
| `skip(wire_type)` | przesuwa kursor poza pole o nieznanym kształcie |
| `at_end()` | `Bool` — prawda, gdy `pos == buf.len()` |

Postać `read_length_delim_view` stanowi krytyczną wydajnościowo ścieżkę dla dekoderów gRPC / Connect działających bez kopiowania — wywołujący tworzą wycinek bezpośrednio na buforze źródłowym zamiast alokować nową listę `List<Byte>`.

## Model błędów {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Wariant | Kiedy występuje |
|---------|------|
| `UnexpectedEof` | Czytnik napotkał koniec bufora w trakcie odczytu pola |
| `VarintOverflow` | Łańcuch bitów kontynuacji wartości varint przekroczył 10 bajtów (limit ze specyfikacji) |
| `InvalidWireType { bits }` | 3 najniższe bity spoza zbioru `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Zadeklarowana długość pola length-delimited jest większa niż pozostały bufor |
| `InvalidUtf8` | Funkcja `read_string` nie przeszła walidacji skalarnych wartości Unicode |
| `InvalidFieldNumber(0)` | Numer pola 0 (zarezerwowany przez specyfikację) |
| `UnsupportedGroup` | Typ binarny 3 lub 4 (wycofane grupy proto2) |

## Uwagi o wydajności {#performance-notes}

- Odczyt i zapis varint to ciasna pętla ograniczona do 10 bajtów (limit specyfikacji zapobiegający przepełnieniu `UInt64`). Błąd `VarintOverflow` jest zgłaszany, jeśli złośliwe dane wejściowe utrzymują bit kontynuacji poza 10. bajtem.
- Odczyty i zapisy o stałej szerokości to pojedyncze operacje ładowania / zapisu little-endian; na architekturze x86-64 kompilują się do instrukcji `MOV` (ścieżka AOT) lub 4/8-bajtowego `memcpy` (interpreter).
- `read_length_delim_view` zwraca pary `(offset, len)`, dzięki czemu wywołujący może wyciąć fragment bufora wejściowego bez kopiowania — to gorąca ścieżka dla bezkopiowego gRPC.
- Walidacja UTF-8 w `read_string` korzysta z tego samego automatu skończonego (DFA), co `core.text.text.from_utf8`, z szybką ścieżką dla poprawnego ASCII.

## Przekazywanie nieznanych pól {#unknown-field-forwarding}

Serwer gRPC implementujący schemat w wersji N musi przekazywać nieznane pola z przychodzących żądań w niezmienionej postaci do usług nadrzędnych (upstream). Wywołanie `Cursor.skip(wire_type)` przesuwa pozycję poza dowolne pole bez analizowania jego ładunku — w połączeniu z rejestrowaniem zakresu bufora pozwala to wywołującemu ponownie wyemitować surowe nieznane bajty w odpowiedzi.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Zobacz także {#see-also}

- [`stdlib/encoding`](/pl/docs/stdlib/encoding) — kodeki JSON / CBOR / MessagePack / Base64 / varint, gdy formatem binarnym nie jest protobuf.
- [`stdlib/http2`](/pl/docs/stdlib/http2) — warstwa transportowa wykorzystywana przez gRPC / Connect.
- [Przewodnik po języku protobuf](https://protobuf.dev/programming-guides/proto3/) firmy Google opisujący konwencje schematów `.proto`.

---
sidebar_position: 3
title: "Kompresja nagłówków QPACK (RFC 9204)"
description: "Tablica statyczna i dynamiczna, kodowanie liczb całkowitych z prefiksem, kodek Huffmana, instrukcje strumieni kodera i dekodera oraz interfejsy sekcji pól."
status: partial
status_detail: "Adaptery sesji core.net.http3.qpack są stabilne w core-tests/net/http3/qpack, a szczegółowe zestawy core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} mają częściowe pokrycie w interpreterze; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/pl/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK adaptuje HPACK na potrzeby dostarczanych poza kolejnością strumieni
QUIC w HTTP/3. Zamiast modyfikować tablicę dynamiczną bezpośrednio wewnątrz
bloków nagłówków żądań, QPACK izoluje aktualizacje tablicy na dedykowanych
jednokierunkowych strumieniach *kodera* (encoder) i *dekodera* (decoder),
aby uniknąć blokowania na początku kolejki (head-of-line blocking) pomiędzy
niezależnymi żądaniami.

## Szybki start {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Wyszukaj kanoniczny wpis statyczny z załącznika A do RFC 9204 (:method: GET = indeks 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Zakoduj i zdekoduj bezstanową sekcję pól QPACK (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Układ podmodułów (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Moduł | Rola |
| --- | --- |
| `core.net.h3.qpack.static_table` | Załącznik A do RFC 9204 — 99 wpisów statycznych (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Tablica dynamiczna ograniczona bajtowo ze śledzeniem referencji i usuwaniem od najstarszego wpisu |
| `core.net.h3.qpack.integer` | Kodek liczb całkowitych z prefiksem (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Kanoniczny koder i dekoder Huffmana z załącznika B do RFC 7541 |
| `core.net.h3.qpack.encoder` | Bezstanowy koder sekcji pól (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Dekoder sekcji pól oraz `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Kodeki instrukcji strumienia kodera i strumienia dekodera |
| `core.net.h3.qpack.session` | Stanowy `QpackSession` koordynujący kodowanie dynamiczne (`encode_stream`) oraz oba strumienie sterujące |

## Liczby całkowite z prefiksem (§4.1.1) {#prefixed-integers-4-1-1}

Liczby całkowite pakują się do `N` młodszych bitów bajtu kodu operacji,
przelewając się do 7-bitowych bajtów kontynuacji (z ustawionym najstarszym
bitem), gdy `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Przykłady z prefiksem 5-bitowym:

| Wartość | Bajty w sieci |
| ---: | --- |
| `10` | `0x0A` (kod operacji `0x00`) |
| `31` | `0x1F 0x00` (maksimum w bajcie + kontynuacja zero) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (kod operacji `0xC0`) |

## Tablice statyczna i dynamiczna (§3.2) {#static-and-dynamic-tables-3-2}

### Tablica statyczna (`static_table`) {#static-table-statictable}

99 niezmiennych wpisów (`0..=98`), w tym `:authority` (`0`), `:path: /` (`1`),
`:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`),
`:status: 200` (`25`), `:status: 500` (`71`) oraz `user-agent` (`95`).

Użyj `core.net.h3.qpack.static_table.get(index)`, aby odczytać wpis.
Statyczne pole indeksowane o indeksie `>= 99` zwraca
`QpackDecodeError.InvalidIndex(index)`. Przekazanie dynamicznego pola
indeksowanego do bezstanowego `decode_field_section` zwraca
`DynamicTableNotSupported`; dla referencji dynamicznych użyj `QpackSession`
lub `core.net.http3.qpack.QpackDecoder`.

### Tablica dynamiczna (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` ustanawia górny limit w bajtach i startuje
z `0` aktywnej pojemności. `set_capacity` odrzuca wartości powyżej
`max_capacity` błędem `DynamicTableError.CapacityExceedsSettings`. Każdy wpis
kosztuje `name.len() + value.len() + 32` bajtów. Eksmisja usuwa najpierw
najstarszy wpis bez referencji i odmawia usunięcia wpisów z aktywnymi
referencjami ze strumieni. `insert` i `duplicate` zwracają `Result<UInt64, DynamicTableError>`
przenoszący przypisany indeks bezwzględny, wyszukiwany za pomocą `get_by_absolute`.

## Instrukcje strumieni kodera i dekodera (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Strumień kodera (§4.3.1) {#encoder-stream-4-3-1}

| Starsze bity | Instrukcja | Szerokość prefiksu |
| :---: | --- | :---: |
| `001` | Ustaw pojemność tablicy dynamicznej | 5 bitów |
| `1T` | Wstaw z referencją do nazwy (`T=1` statyczna, `T=0` dynamiczna) | 6 bitów |
| `01H` | Wstaw z literałem nazwy (`H=1` Huffman) | 5 bitów |
| `000` | Duplikuj istniejący wpis dynamiczny | 5 bitów |

### Strumień dekodera (§4.3.2) {#decoder-stream-4-3-2}

| Starsze bity | Instrukcja | Szerokość prefiksu |
| :---: | --- | :---: |
| `1` | Potwierdzenie sekcji (`stream_id`) | 7 bitów |
| `01` | Anulowanie strumienia (`stream_id`) | 6 bitów |
| `00` | Przyrost licznika wstawień (`delta`) | 6 bitów |

## Sekcje pól (§4.5) {#field-sections-4-5}

Każdy ładunek `HEADERS` lub `PUSH_PROMISE` zaczyna się od 2-polowego prefiksu:

```text
[Encoded Required Insert Count (prefiks 8-bitowy)]
[Sign-bit + Delta Base (prefiks 7-bitowy)]
[wiersze pól...]
```

Blok wyłącznie statyczny zaczyna się od `0x00 0x00`. Kody operacji wierszy pól
(`T` = statyczne, `N` = nigdy nieindeksowane, `H` = Huffman):

| Starsze bity | Reprezentacja wiersza pola | Prefiks |
| :---: | --- | :---: |
| `1T` | Indeksowany wiersz pola | 6 bitów |
| `01NT` | Dosłowny wiersz pola z referencją do nazwy | 4 bity |
| `001NH` | Dosłowny wiersz pola z dosłowną nazwą | 3 bity |
| `0001` | Indeksowany wiersz pola, post-base | 4 bity |
| `0000N` | Dosłowny wiersz pola z referencją do nazwy post-base | 3 bity |

Na przykład statyczne pseudonagłówki `GET https://example.com/` kodują się
jako `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`,
`:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Kodek Huffmana (Załącznik B do RFC 7541) {#huffman-codec-rfc-7541-appendix-b}

Wartości literałów łańcuchowych niosą wiodącą flagę `H` oraz długość w bajtach
z 7-bitowym prefiksem (dosłowne nazwy używają 3-bitowego prefiksu długości w
wierszach pól `001NHxxx` oraz 5-bitowego prefiksu w instrukcjach kodera
`01Hxxxxx` `InsertWithLiteralName`). Koder wybiera kodowanie Huffmana wyłącznie wtedy, gdy jest ono
ściśle krótsze od surowych bajtów. Dekoder akceptuje 0–7 końcowych bitów `1`
dopełnienia EOS i odrzuca pełne kody EOS, dopełnienie dłuższe niż 7 bitów
lub obcięte słowa kodowe.

:::note{title="Uwaga dotycząca kompilacji natywnej na macOS"}
Interpreter przechodzi pełny 256-bajtowy alfabet Huffmana w obie strony. Natywna kompilacja AOT na macOS obecnie zatrzymuje się podczas obniżania tablicy roboczej dekodera o stałym rozmiarze.
:::

## Stanowe API sesji (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Używaj `core.net.h3.qpack.{encode_field_section, decode_field_section}` dla
bezstanowych sekcji nad `QpackHeaderField`. Dla stanowej kompresji dynamicznej
nad wartościami `HeaderField` z HTTP/2 skonstruuj `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`
z wynegocjowaną pojemnością tablicy oraz limitem zablokowanych strumieni:

1. Wywołaj `encode` na mutowalnym `QpackEncoder`, dopisując sekcję pól oraz wszelkie instrukcje strumienia kodera do osobnych buforów wyjściowych.
2. Przekaż uporządkowane bajty strumienia kodera do `QpackDecoder.feed_encoder_stream` (częściowe instrukcje są buforowane między wywołaniami), a następnie wywołaj `decode` z `stream_id` oraz kompletną sekcją pól.
3. W przypadku `DecodeOutput.Blocked` zachowaj zakodowaną sekcję i ponów po nadejściu kolejnych aktualizacji kodera albo wywołaj `cancel_stream` przy porzuceniu strumienia. Przekroczenie wynegocjowanego limitu zablokowanych strumieni zwraca `BlockedStreamLimitExceeded`.
4. Opróżnij informacje zwrotne dekodera za pomocą `take_decoder_stream` i przekaż je do `feed_decoder_stream` drugiej strony, aby zaległe referencje w tablicy dynamicznej mogły zostać zwolnione.

## Zobacz także {#see-also}

- [Przegląd `core.net.h3`](/pl/docs/stdlib/net/http3/) — mapa modułów i tabela zgodności.
- [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` i prefiksy strumieni QPACK.
- [`core.net.http2`](/pl/docs/stdlib/http2) — HPACK współdzielący tablicę Huffmana z RFC 7541.

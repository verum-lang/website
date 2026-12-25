---
sidebar_position: 3
title: Kompresja nagłówków QPACK (RFC 9204)
description: Tablica statyczna i dynamiczna, kodowanie liczb całkowitych z prefiksem, kodek Huffmana, instrukcje strumieni kodera i dekodera oraz sekcje pól.
locale: "pl"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/pl/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK to wariant protokołu HPACK dostosowany do dostarczania strumieni
w HTTP/3 poza kolejnością. W przeciwieństwie do HPACK, który umieszcza
aktualizacje tablicy dynamicznej wewnątrz strumienia, QPACK izoluje mutacje
tablicy na osobnych strumieniach *kodera* (encoder) i *dekodera* (decoder),
dzięki czemu sekcje pól w strumieniach żądań mogą odwoływać się do tablicy
bez powodowania blokowania na początku kolejki (head-of-line blocking).

Struktura modułów `core.net.h3.qpack`:

| Moduł | Rola |
|--------|------|
| `qpack.static_table` | Załącznik A do RFC 9204 — 99 wpisów statycznych |
| `qpack.dynamic_table` | Tablica ograniczona rozmiarem w bajtach z usuwaniem od najstarszego wpisu |
| `qpack.integer` | Kodek liczb całkowitych z prefiksem (§4.1.1) |
| `qpack.huffman` | Koder / dekoder Huffmana (załącznik B do RFC 7541) |
| `qpack.encoder` | Emiter sekcji pól |
| `qpack.decoder` | Parser sekcji pól + `QpackHeaderField` |
| `qpack.instructions` | Kody operacji (opcode) strumieni kodera i dekodera |
| `qpack.session` | Otoczka wiążąca koder/dekoder z ich strumieniami |

## Liczby całkowite z prefiksem (§4.1.1) {#prefixed-integers-4-1-1}

Liczby całkowite są kodowane przy użyciu prefiksu o zmiennej długości
w młodszych bitach pierwszego bajtu oraz bajtów kontynuacji z ustawionym
najstarszym bitem:

```
if value < 2^N - 1:
    emit [opcode | value]           ← N-bitowy prefiks + opcode
else:
    emit [opcode | (2^N - 1)]       ← maska przepełnienia
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← ustawiony bit kontynuacji
        remaining /= 128
    emit [remaining]                ← bajt końcowy, najstarszy bit wyzerowany
```

Przykłady (prefiks 5-bitowy z kodem operacji 0x00):

| Wartość | Postać przewodowa (wire) |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (limit w pierwszym bajcie, następnie kontynuacja 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (z kodem operacji 0xC0, prefiks 5-bitowy) |

Zobacz [`qpack_integer_kat`](#references).

## Tablica statyczna (§3.2.2) {#static-table-3-2-2}

99 wpisów ustalonych na etapie specyfikacji. Kluczowe wiersze:

| Indeks | Nazwa | Wartość |
|------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Do odczytu wpisu służy `core.net.h3.qpack.static_table.get(index)`. Dekoder
pól zwraca indeksowaną nazwę i wartość w odpowiedniej kolejności. Pole
indeksowane statycznie o indeksie 99 zwraca `QpackDecodeError.InvalidIndex(99)`.
Pole indeksowane dynamicznie w dekoderze sekcji pól zwraca
`DynamicTableNotSupported`. Do dekodowania sekcji odwołujących się do wpisów
dynamicznych należy użyć sesji.

## Tablica dynamiczna (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` ustawia górny limit w bajtach. Tablica
rozpoczyna pracę z pojemnością równą zero. `set_capacity` odrzuca wartości
przekraczające limit błędem `DynamicTableError.CapacityExceedsSettings`.
Koszt każdego wpisu to długość jego nazwy i wartości w bajtach UTF-8 powiększona
o 32 bajty. Usuwanie rozpoczyna się od najstarszego wpisu i zatrzymuje się na
wpisie, do którego nadal istnieją odwołania.

`insert` oraz `duplicate` zwracają bezwzględne indeksy typu `UInt64`.
`get_by_absolute` zwraca `Maybe<DynEntry>`. Sekcje pól wykorzystują indeksy
względne wobec bazy sekcji, w tym indeksy po bazie (post-base) dla nowszych
wpisów.

Zobacz [`qpack_dynamic_table`](#references).

## Instrukcje strumienia kodera (§4.3.1) {#encoder-stream-instructions-4-3-1}

Taksonomia kodów operacji (starsze bity pierwszego bajtu):

| Opcode | Instrukcja | Szerokość prefiksu |
|:------:|-------------|:------------:|
| `001` | Ustawienie pojemności tablicy dynamicznej (Set Dynamic Table Capacity) | 5 bitów |
| `1T`  | Wstawienie z odwołaniem do nazwy (Insert with Name Reference; T = flaga statyczna) | 6 bitów |
| `01H` | Wstawienie z nazwą dosłowną (Insert with Literal Name; H = flaga Huffmana) | 5 bitów |
| `000` | Duplikacja (odwołanie do istniejącego wpisu) | 5 bitów |

Układ bitów bajtu kodu operacji:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → statyczna, T=0 → dynamiczna)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Zobacz [`qpack_instructions_kat`](#references).

## Instrukcje strumienia dekodera (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Instrukcja | Szerokość prefiksu |
|:------:|-------------|:------------:|
| `1`    | Potwierdzenie sekcji (Section Acknowledgement) | 7 bitów |
| `01`   | Anulowanie strumienia (Stream Cancellation) | 6 bitów |
| `00`   | Zwiększenie licznika wstawień (Insert Count Increment) | 6 bitów |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Sekcje pól (§4.5) {#field-sections-4-5}

Sekcja pól stanowi ładunek ramki `HEADERS` lub `PUSH_PROMISE`. Prefiks:

```
[Encoded Required Insert Count (prefiks 8-bitowy, varint)]
[Bit znaku + Delta Base (prefiks 7-bitowy, varint)]
[wiersze pól...]
```

Sekcja korzystająca wyłącznie z tablicy statycznej zaczyna się od `0x00 0x00`.
Starsze bity kolejnego bajtu identyfikują reprezentację. Ustawiony bit `T`
wybiera tablicę statyczną, `N` oznacza pole, które nigdy nie może być
indeksowane, a `H` wskazuje nazwę zakodowaną metodą Huffmana.

| Opcode | Wiersz pola | Prefiks |
|:------:|------|:------:|
| `1T` | Indeksowany | 6 bitów |
| `01NT` | Dosłowny z odwołaniem do nazwy | 4 bity |
| `001NH` | Dosłowny z nazwą dosłowną | 3 bity |
| `0001` | Indeksowany, post-base | 4 bity |
| `0000N` | Dosłowny z odwołaniem do nazwy post-base | 3 bity |

Przykład — `:method: GET` (indeks statyczny 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — indeksowany wiersz pola, statyczny
```

Przykład — trójpolowy wiersz żądania dla `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (statyczny 17)
[0xD7]             ← :scheme https (statyczny 23)
[0xC1]             ← :path / (statyczny 1)
```

Zobacz [`qpack_field_section_kat`](#references).

## Kodek Huffmana (załącznik B do RFC 7541) {#huffman-codec-rfc-7541-appendix-b}

QPACK ponownie wykorzystuje tablicę Huffmana z HPACK. Łańcuchy znaków wewnątrz
wierszy pól przenoszą wiodący bit wskazujący kodowanie Huffmana względem
zapisu dosłownego:

```
[H x x x x x x x]   ← H = flaga Huffmana, 7-bitowy prefiks długości
[zakodowane bajty...]
```

Koder wybiera kodowanie Huffmana wtedy i tylko wtedy, gdy zakodowana długość
jest ostro mniejsza niż surowa długość w bajtach. Zobacz
[`qpack_huffman_roundtrip`](#references) oraz
[`rfc9204_qpack_huffman`](#references).

Publiczny dekoder akceptuje od zera do siedmiu końcowych bitów jedynkowych
z prefiksu EOS. Odrzuca pełny kod EOS na wejściu, dłuższe dopełnienie oraz
niekompletne słowa kodowe. W książce kodowej RFC ciąg `www.example.com`
wykorzystuje 89 bitów treści i zajmuje 12 bajtów. Interpreter wykonuje też
bezstratny przebieg tam i z powrotem (round-trip) dla pełnego 256-bajtowego
alfabetu. Natywna kompilacja na macOS zatrzymuje się obecnie podczas obniżania
tablicy roboczej dekodera o stałym rozmiarze.

## Powierzchnia API {#api-surface}

Do bezstanowych sekcji z `QpackHeaderField` służą funkcje
`core.net.h3.qpack.encode_field_section` i `decode_field_section`. Dla
wartości `HeaderField` z HTTP/2 moduł `core.net.http3.qpack` udostępnia
`QpackEncoder` oraz `QpackDecoder`. Każda instancja posiada własny,
mutowalny stan sesji. Oba obiekty konstruuje się z uzgodnioną pojemnością
tablicy oraz limitem zablokowanych strumieni.

1. Wywołaj `encode` na mutowalnym koderze. Dopisuje on sekcję pól oraz
   ewentualne aktualizacje strumienia kodera do osobnych buforów wyjściowych.
2. Przekazuj uporządkowane aktualizacje do `feed_encoder_stream`. Pojedyncze
   wywołanie może dostarczyć część instrukcji. Wywołaj `decode` na mutowalnym
   dekoderze, podając identyfikator strumienia oraz kompletną sekcję pól.
3. W przypadku `DecodeOutput.Blocked` zachowaj dane wejściowe i ponów próbę
   na tym samym strumieniu po nadejściu kolejnych aktualizacji. Jeśli
   porzucasz strumień, wywołaj `cancel_stream`. Przekroczenie uzgodnionego
   limitu zwraca `BlockedStreamLimitExceeded`.
4. Wyślij bajty z `take_decoder_stream` do metody `feed_decoder_stream` po
   stronie partnera. Informacja zwrotna obejmuje potwierdzenia, zwiększenia
   licznika wstawień oraz anulowania zwalniające zaległe odwołania.

## Odnośniki {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`

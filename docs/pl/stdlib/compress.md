---
sidebar_position: 35
title: "core.compress — kodeki kompresji"
description: "Kodeki Gzip, surowy DEFLATE, zlib, Brotli, Zstd (ze słownikami) oraz LZ4 w czystym Verum z ograniczonym dekodowaniem, ochroną przed bombami dekompresyjnymi i wyborem algorytmu w czasie wykonania."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą dla mod_gzip, mod_lz4, mod_brotli i mod_zstd (stable) oraz pokrywają warstwę najwyższego poziomu Algorithm i CompressError w core-tests/compress/mod (partial); pełny parytet natywnego AOT pozostaje śledzony."
locale: "pl"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/pl/docs/stdlib/compress"
---

# `core.compress` — kodeki kompresji {#core-compress-compression-codecs}

`core.compress` dostarcza napisane w czystym Verum jednorazowe kodery oraz
ograniczone dekodery w **Pierścieniu 5 (domain)** obejmujące **Gzip** (RFC 1952),
**surowy DEFLATE** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932),
**Zstandard** (RFC 8878, w tym słowniki surowe i trenowane), **LZ4** (strumienie
ramkowane i surowe bloki) oraz **Identity** (przezroczyste przekazanie bez zmian).

Każdy dekoder egzekwuje jawny dodatni pułap `max_output_bytes`, aby zatrzymać
bomby dekompresyjne, i buforuje zdekodowane bajty transakcyjnie, dzięki czemu
każdy błąd pozostawia bufor docelowy wywołującego nienaruszony.

## Wybór kodeka kompresji {#choosing-a-compression-codec}

| Kodek / API | Moduł | Najlepsze zastosowania | Uwagi |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Przechowywanie ogólnego przeznaczenia, RPC oraz małe powtarzające się ładunki | Wysoki stopień kompresji i szybkość; obsługuje słowniki surowe i trenowane (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Ultraszybkie pamięci podręczne, ramki WAL i potoki czasu rzeczywistego | Ramkowane (`encode`/`decode` z XXH32) lub surowe bloki (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Statyczne zasoby HTTP/web (`Content-Encoding: br`) | Najwyższy stopień kompresji dla tekstu/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | Starsze HTTP (`gzip`), archiwa `.tar.gz` oraz uniwersalna interoperacyjność | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 oraz surowy DEFLATE RFC 1951 |
| **Dynamiczny wybór algorytmu** | `core.compress.Algorithm` | Negocjowanie nagłówków `Content-Encoding` w czasie wykonania | `Algorithm.from_content_encoding` + najwyższego poziomu `encode`/`decode` (w tym `Identity`) |

## Szybki start {#quick-start}

### Dekodowanie elementu gzip {#decode-a-gzip-member}

Ten kompletny program dekoduje ustalony element gzip i weryfikuje wynik
(uruchom za pomocą `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Jeden kompletny element gzip zawierający bajty UTF-8 napisu "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Dyspozycja `Content-Encoding` w czasie wykonania i słowniki Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Ramki LZ4 vs surowe bloki {#lz4-frames-vs-raw-blocks}

Użyj `Lz4.encode` / `Lz4.decode` dla samoopisowych strumieni ramkowanych z
sumami kontrolnymi XXH32 bloków i zawartości, lub `Lz4.encode_raw` /
`Lz4.decode_raw`, gdy otaczający kontener zapewnia już ramkowanie i sprawdzanie
integralności:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Wybór kodeka {#choosing-a-codec}

| Kodek | Kontrola integralności | Słowniki | Typowe zastosowania |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (plus opcjonalne CRC-16 nagłówka) | Nie | HTTP `Content-Encoding: gzip`, archiwa `.tar.gz`, przenośna interoperacyjność narzędzi. |
| `Deflate` | Brak | Nie | Surowe strumienie RFC 1951 wewnątrz kontenerów wyższego poziomu (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Odrzucane (`DictionaryMismatch`) | Strumienie `IDAT` PNG oraz ramkowane ładunki RFC 1950. |
| `Brotli` | Walidacja strumienia bitów | Wbudowany statyczny słownik RFC 7932 | HTTP `Content-Encoding: br` dla zasobów HTML, CSS, JavaScript i JSON. |
| `Zstd` | Opcjonalne XXH64 (weryfikowane przy dekodowaniu) | Surowy prefiks historii lub trenowany słownik RFC 8878 | Pakiety `.tar.zst`, ładunki RPC, strony baz danych, słowniki małych komunikatów. |
| `Lz4` | XXH32 (tryb ramkowany) / Brak (tryb surowy) | Odrzucane (`DictionaryMismatch`) | Potoki wrażliwe na opóźnienia, bufory IPC/RDMA, bloki logów. |
| `Identity` | Brak | Nie | Rezerwowe przezroczyste przekazanie z tym samym zabezpieczeniem `max_output_bytes`. |

## Struktura modułu {#module-layout}

| Moduł | Eksporty | Suma kontrolna / ramkowanie |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, protokół `Codec`, wolne funkcje `encode` i `decode`. | Dyspozytor czasu wykonania dla wszystkich kodeków + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Współdzielony kodek DEFLATE; CRC-32 + ISIZE dla gzip, Adler-32 dla zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Strumień bitów RFC 7932 + wbudowany słownik statyczny. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Ramki RFC 8878, weryfikacja sumy kontrolnej zawartości XXH64, słowniki surowe i trenowane. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Standardowe i pomijalne ramki LZ4 (sumy XXH32 bloków i zawartości) + surowe bloki. |

## `Algorithm` i negocjacja HTTP {#algorithm-and-http-negotiation}

`Algorithm` ma siedem wariantów i implementuje `Display`, `Debug`,
`PartialEq` oraz `Eq`:

| Wariant | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Uwagi |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Dopasowuje `"gzip"` (bez rozróżniania wielkości liter ASCII) | Kontener RFC 1952 wokół DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Dopasowuje `"deflate"` | Surowy DEFLATE RFC 1951 (bez otoczki). |
| `Algorithm.Zlib` | `"deflate"` | *(wybierz `Algorithm.Zlib` jawnie)* | Kontener zlib RFC 1950; dzieli token HTTP z `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Dopasowuje `"br"` | Gęsty kodek RFC 7932 zoptymalizowany pod tekst. |
| `Algorithm.Zstd` | `"zstd"` | Dopasowuje `"zstd"` | Kodek RFC 8878 o regulowanej szybkości/stopniu kompresji. |
| `Algorithm.Lz4` | `"lz4"` | Dopasowuje `"lz4"` | Szybki kodek ramkowy/blokowy. |
| `Algorithm.Identity` | `"identity"` | Dopasowuje `"identity"` | Przekazanie bez operacji (no-op). |

Nieznane tokeny zwracają `Maybe.None`. Ponieważ token HTTP `"deflate"` jest
niejednoznaczny, `from_content_encoding` odwzorowuje go na surowy
`Algorithm.Deflate`; wybierz `Algorithm.Zlib` jawnie, gdy druga strona używa
ramkowania zlib.

## Protokół `Codec` vs jednostkowe struktury kodeków {#codec-protocol-vs-unit-codec-structs}

`core.compress` definiuje jednorazowy protokół `Codec` obok wolnych funkcji
dyspozycji czasu wykonania:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Własne metody na wbudowanych jednostkowych strukturach kodeków"}
Wbudowane typy jednostkowe kodeków (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) udostępniają `ALGORITHM`, `encode`, `decode` oraz rozszerzenia specyficzne dla kodeka jako elementy własne, a nie bloki `implement Codec for ...`. Wywołuj je bezpośrednio (np. `Gzip.encode(...)`), gdy algorytm jest znany statycznie, lub użyj `core.compress.encode(algo, ...)` i `core.compress.decode(algo, ...)` dla dyspozycji w czasie wykonania.
:::

## Metody kodeków i poziomy kompresji {#codec-methods-and-compression-levels}

Wszystkie kodery zwracają `Result<Int, CompressError>` z liczbą bajtów
dopisanych do `out`. Wszystkie dekodery przyjmują `input: &[Byte]`, dodatni
`max_output_bytes: Int` oraz `out: &mut List<Byte>`, zwracając liczbę
dopisanych zdekodowanych bajtów.

| Kodek | Metody | Poziomy (domyślny / zapasowy spoza zakresu) | Zachowanie dekodowania |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` bez kompresji (stored), `1..=9` głębokość wyszukiwania (domyślny i zapasowy `6`). | `decode` odczytuje 1+ kolejnych kompletnych elementów gzip; `decode_single` akceptuje dokładnie jeden element. Waliduje CRC16 nagłówka (jeśli obecny), CRC-32 ładunku oraz ISIZE. Odrzuca nadmiarowe bajty, w tym dopełnienie zerami. |
| `Deflate` | `encode`, `decode` | `0` bez kompresji, `1..=9` głębokość wyszukiwania (domyślny i zapasowy `6`). | Dekoduje jeden kompletny surowy strumień DEFLATE (bloki stored, ze stałym i dynamicznym kodowaniem Huffmana); odrzuca nadmiarowe bajty. |
| `Zlib` | `encode`, `decode` | `0` bez kompresji, `1..=9` głębokość wyszukiwania (domyślny i zapasowy `6`). | Dekoduje jeden strumień zlib, walidując bity kontrolne CMF/FLG oraz stopkę Adler-32. Strumienie z zadanym słownikiem zwracają `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (domyślny i zapasowy `4`); `window_bits` `10..=24` (domyślny i zapasowy `22`). | Dekoduje jeden kompletny strumień RFC 7932 z użyciem wbudowanego słownika statycznego; odrzuca niezerowe bity końcowego dopełnienia i nadmiarowe bajty. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` oraz ujemne szybkie poziomy `-131072..=-1` (domyślny, `0` i zapasowy `3`). | Dekoduje połączone ramki standardowe i pomijalne, weryfikując zadeklarowany rozmiar zawartości oraz sumę XXH64, jeśli jest obecna. Koder zapisuje co najwyżej jedno dopasowanie na skompresowany blok i pomija opcjonalną sumę kontrolną. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (domyślny i zapasowy `1`). | `encode` zapisuje niezależne bloki 64 KiB z sumami kontrolnymi XXH32 bloków i zawartości. `decode` odczytuje ramki standardowe i pomijalne (w tym bloki zależne); identyfikatory zadanych słowników powodują `DictionaryMismatch`. `encode_raw`/`decode_raw` operują na pojedynczym nieramkowanym bloku. |

### Słowniki Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` oraz
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` przyjmują albo
trenowany [słownik RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
(przenoszący magiczną wartość `0xec30a437`, niezerowy identyfikator słownika,
tablice entropii i powtórzone przesunięcia), albo surowy prefiks historii:

- Trenowane słowniki osadzają swój identyfikator w nagłówku ramki; brakujący lub niezgodny identyfikator daje `CompressError.DictionaryMismatch`.
- Surowe prefiksy nie niosą identyfikatora; wywołujący musi dostarczyć dokładnie ten sam wycinek bajtów przy kodowaniu i dekodowaniu.

## Ochrona przed bombami dekompresyjnymi i semantyka transakcyjna {#decompression-bomb-protection-and-transactional-semantics}

Każdy dekoder egzekwuje trzy niezmienniki bezpieczeństwa:

1. **Obowiązkowe dodatnie ograniczenie:** `max_output_bytes <= 0` kończy się natychmiast błędem `CompressError.OutputTooLarge { limit: max_output_bytes }`. Limit ogranicza łączną liczbę bajtów dopisywanych przez wszystkie połączone elementy lub ramki.
2. **Wyjście transakcyjne:** Dekodery buforują zdekodowane bajty w buforze wewnętrznym i dopisują do `out` dopiero po pomyślnym przejściu wszystkich sprawdzeń ramkowania, sum kontrolnych oraz nadmiarowych bajtów. Jakiekolwiek niepowodzenie — nawet na drugim elemencie po sukcesie pierwszego — pozostawia istniejące bajty w `out` nienaruszone.
3. **Izolowana historia:** Bajty obecne już w `out` przed wywołaniem nigdy nie są widoczne dla odniesień wstecznych LZ77.

:::caution{title="Budżetowanie pamięci i warstwowe limity"}
Ponieważ dekodery buforują zdekodowane wyjście przed dopisaniem do `out`, szczytowe zużycie pamięci podczas dekodowania wynosi do dwukrotności rozmiaru zdekodowanego ładunku. Zawsze ograniczaj rozmiar skompresowanego wejścia przed dekodowaniem, dobieraj realistyczne `max_output_bytes`, a dla skompresowanych archiwów takich jak `.tar.gz` łącz dekompresję ze [ścisłym czytnikiem tar](/pl/docs/stdlib/archive#strict-complete-stream-reading) oraz jego własnym `TarReadLimits`. Sumy kontrolne (CRC-32, Adler-32, XXH32, XXH64) wykrywają wyłącznie uszkodzenia; nie uwierzytelniają niezaufanego nadawcy.
:::

## Taksonomia błędów {#error-taxonomy}

`CompressError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`:

| Wariant | Pola publiczne / ładunek | Kiedy zwracany |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Błędny nagłówek magiczny, niepoprawny nagłówek/drzewo/odniesienie wsteczne, ucięcie, niezgodność sumy kontrolnej, niezerowe dopełnienie lub nadmiarowe bajty. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, ekspansja przekraczająca `max_output_bytes` lub przepełnienie rozmiaru listy wyjściowej. |
| `DictionaryMismatch` | *(brak)* | Brakujący/niezgodny identyfikator słownika Zstd lub ustawiona flaga zadanego słownika w strumieniu zlib bądź LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Zadeklarowany błąd dla niedostępnego algorytmu. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Zadeklarowany błąd dla niewystarczającej stałej pamięci wyjściowej. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Zadeklarowany błąd dla niepoprawnego poziomu kodera. |
| `IoFailure` | `(Text)` | Błąd I/O lub przepełnienie limitu rozmiaru (np. sprawdzenia rozmiaru w `Zstd.encode`). |

## Bieżące ograniczenia {#current-limitations}

- **Diagnostyka budowania natywnego AOT dla Brotli:** W interpreterze `Brotli` koduje i dekoduje strumienie referencyjne czysto. Kompilacja `br_compressed` w `core/compress/mod_brotli.vr` przez backend LLVM może zgłosić `Unproven native array storage`; projekty korzystające z tej ścieżki uruchamiaj za pomocą `verum run --tier interpret`.
- **Jednorazowe API buforowane:** Adaptery opakowujące strumieniowe `Read`/`Write` nie są jeszcze dostarczane; kodeki operują na kompletnych wycinkach w pamięci i buforach `List<Byte>`.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — pokrycie tokenów `Algorithm`, parsowania bez rozróżniania wielkości liter i `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — surowy DEFLATE, wieloelementowy gzip, błędy CRC/ISIZE oraz zlib w interpreterze. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — surowe bloki, strumienie ramkowane, limity, uszkodzone przesunięcia oraz sumy kontrolne XXH32 w interpreterze. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — przekształcenia słownika statycznego, konteksty bloków, limity dekodowania i zniekształcone strumienie w interpreterze. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — sumy kontrolne, słowniki surowe/trenowane, połączone ramki, dekodowanie Huffmana/FSE i limity w interpreterze. |

## Zobacz także {#see-also}

- [`core.archive`](/pl/docs/stdlib/archive) — pakowanie tar komponowane nad `core.compress`.
- [`core.encoding`](/pl/docs/stdlib/encoding) — kodeki JSON, Base64, hex i varint.
- [`core.net`](/pl/docs/stdlib/net) — integracja transportowa nagłówków HTTP `Content-Encoding`.

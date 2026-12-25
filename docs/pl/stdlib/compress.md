---
title: core.compress — kodeki kompresji
description: Kompresja Gzip, surowy DEFLATE, zlib, LZ4, Brotli i Zstd, ograniczone dekodowanie oraz wybór kodeka.
status: regression-only
locale: "pl"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/pl/docs/stdlib/compress"
---

# `core.compress` — kodeki kompresji {#core-compress-compression-codecs}

Gzip, surowy DEFLATE, zlib, LZ4, Brotli i Zstd udostępniają kodery oraz
ograniczone dekodery napisane w języku Verum. `Identity` kopiuje bajty bez
kompresji.

## Dekodowanie pojedynczego elementu gzip {#decode-one-gzip-member}

Ten kompletny program dekoduje ustalony element gzip i weryfikuje jego wynik.
Uruchom go w projekcie za pomocą `verum run --tier interpret`.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Jeden kompletny element gzip zawierający bajty UTF-8 napisu "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

Przykład weryfikuje wykonanie w interpreterze. Nie potwierdza on natywnego
wsparcia AOT dla każdej operacji kompresji.

## Kontrakt dekodowania {#decoding-contract}

Poniższe metody dekodujące przyjmują `input: &[Byte]`, dodatnią wartość
`max_output_bytes: Int` oraz `out: &mut List<Byte>`. Zwracają
`Result<Int, CompressError>` z liczbą dopisanych bajtów w przypadku powodzenia.

| Metoda | Akceptowane dane wejściowe |
|---|---|
| `Gzip.decode` | Jeden lub więcej kolejnych kompletnych elementów gzip. |
| `Gzip.decode_single` | Dokładnie jeden kompletny element gzip. |
| `Deflate.decode` | Jeden kompletny surowy strumień DEFLATE, bez kontenera. |
| `Zlib.decode` | Pojedynczy strumień zlib z prawidłowym oknem, nagłówkiem i sumą kontrolną Adler-32. |
| `Lz4.decode` | Kompletne ramki LZ4, w tym ramki pomijalne oraz bloki zależne. |
| `Lz4.decode_raw` | Pojedynczy surowy blok LZ4. |
| `Brotli.decode` | Dokładnie jeden kompletny strumień Brotli. |
| `Zstd.decode` | Kompletne ramki Zstandard, w tym ramki konkatenowane i pomijalne. |
| `Zstd.decode_with_dict` | Ramki Zstandard ze współdzielonym prefiksem historii lub wytrenowanym słownikiem. |

Limit dotyczy sumy bajtów dopisanych we wszystkich elementach lub ramkach.
Wcześniej istniejące bajty wyjściowe zostają zachowane. Błąd pozostawia `out`
bez zmian, nawet wtedy gdy późniejszy element zawiedzie po poprawnym
zdekodowaniu wcześniejszego elementu. Dekoder przygotowuje wynik pośrednio przed
jego dopisaniem, dlatego należy zaplanować pamięć zarówno na bufor zdekodowanych
danych, jak i na bufor docelowy, zamiast traktować to API jako czytnik
strumieniowy.

Dekodowanie gzip sprawdza nagłówki, opcjonalne pola nagłówka, sumę CRC nagłówka
(jeśli występuje), sumę CRC32 ładunku oraz pole ISIZE. DEFLATE obsługuje bloki
nieskompresowane (stored), ze stałymi kodami Huffmana oraz z dynamicznymi kodami
Huffmana. Nieprawidłowe drzewa kodowe, zarezerwowane symbole, niemożliwe
odwołania wsteczne oraz obcięte dane wejściowe są odrzucane. Nadmiarowe bajty
na końcu, w tym wypełnienie zerami, są odrzucane; `decode_single` odrzuca
również drugi element gzip. Sprawdzenia CRC i długości wykrywają uszkodzenie
danych. Nie uwierzytelniają one nadawcy.

## Strumienie Brotli {#brotli-streams}

Używaj `Algorithm.Brotli` dla treści HTTP zakodowanych jako `br`. Dekoder
automatycznie korzysta ze [statycznego słownika RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8).
Odwołania wsteczne mogą przekraczać granice metabloków w obrębie okna
strumienia. Bajty znajdujące się już w `out` nigdy nie trafiają do tej historii.

Limit `max_output_bytes` ogranicza łączny wynik wszystkich metabloków.
`Brotli.decode` sprawdza końcowe dopełnienie przed dopisaniem jakichkolwiek
bajtów. Obcięcie danych, niezerowe bity dopełnienia oraz nadmiarowe dane na
końcu, w tym drugi strumień, powodują błąd `CorruptInput`. W razie błędu `out`
zachowuje swoją pierwotną zawartość.

Interpreter potrafi odczytywać strumienie z referencyjnych narzędzi Brotli oraz
zapisywać strumienie, które te narzędzia potrafią zdekodować. Podczas
kompilowania dekodera ze źródeł backend LLVM może zgłosić
`Unproven native array storage` dla odczytu spakowanej tablicy w
[`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Jeśli napotkasz tę diagnostykę, uruchom projekt za pomocą `verum run --tier interpret`.

## Ramki i słowniki Zstandard {#zstandard-frames-and-dictionaries}

Dla zwykłych ramek używaj `Algorithm.Zstd`. Dekoder akceptuje bloki surowe,
bloki z powtarzanym bajtem oraz bloki skompresowane. Sprawdza zadeklarowane
rozmiary treści i weryfikuje młodsze 32 bity sumy kontrolnej XXH64, jeśli jest
obecna. Każda ramka rozpoczyna się ze świeżą historią. Poprzednia zawartość
bufora docelowego nie może zaspokoić odwołania wstecznego.

Do kompresji słownikowej wywołuj `Zstd.encode_with_dict(input, dict, level, out)`
oraz `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Po obu stronach
przekaż ten sam wycinek bajtów jako `dict`. Wytrenowany
[słownik Zstandard](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
zawiera identyfikator, tablice entropii oraz początkowe odległości dopasowań.
Gdy ramka określa niezerowy identyfikator słownika, brakujący lub inny
identyfikator powoduje błąd `DictionaryMismatch`. Surowa historia nie ma
identyfikatora. Śledź właściwy prefiks oddzielnie, ponieważ dekoder nie potrafi
niezawodnie wykryć innego surowego prefiksu.

## Limity i błędy {#limits-and-errors}

Ogranicz rozmiar skompresowanego wejścia przed wywołaniem dekodera i dobierz
realistyczny budżet wyjścia dla aplikacji. Dodatni limit ekspansji nie zastępuje
limitów na rozmiar przychodzącego żądania, liczbę równoczesnych żądań ani format
wewnątrz zdekodowanych bajtów. W przypadku archiwum tar skompresowanego za pomocą
gzip najpierw wykonaj dekodowanie, a następnie wywołaj
[ścisły czytnik tar](/pl/docs/stdlib/archive#strict-complete-stream-reading) z jego
własną polityką zasobów.

| Błąd | Znaczenie |
|---|---|
| `CorruptInput(Text)` | Nieprawidłowe ramkowanie, obcięcie danych, suma kontrolna lub skompresowane dane. |
| `OutputTooLarge { limit }` | Niedodatni limit wyjścia lub ekspansja przekraczająca budżet. |
| `UnsupportedAlgorithm(Algorithm)` | Zadeklarowany błąd dla niedostępnego algorytmu. |
| `BufferTooSmall { need, have }` | Zadeklarowany błąd dla niewystarczającego stałego bufora wyjściowego. |
| `InvalidLevel { algo, level }` | Zadeklarowany błąd dla nieprawidłowego poziomu kodera. |
| `DictionaryMismatch` | Niekompatybilny lub niedostępny słownik. |
| `IoFailure(Text)` | Błąd wejścia/wyjścia lub nośnik przepełnienia rozmiaru (np. sprawdzenia rozmiaru w `Zstd.encode`). |

Interfejsy zlib i LZ4 nie akceptują wstępnie zadanego słownika. Strumienie
deklarujące taki słownik kończą się błędem `DictionaryMismatch`.

## Wybór poziomu kompresji {#choose-a-compression-level}

Dla `Gzip.encode`, `Deflate.encode` i `Zlib.encode` poziom 0 zapisuje bloki bez
kompresji. Poziomy od 1 do 9 określają głębokość wyszukiwania powtarzających się
sekwencji. Koder zapisuje bloki nieskompresowane (stored) lub ze stałymi kodami
Huffmana. Poziom spoza zakresu wybiera wartość 6.

`Lz4.encode` zapisuje niezależne bloki o rozmiarze do 64 KiB z sumami kontrolnymi
bloków i treści. Poziomy od 1 do 12 kontrolują nakład pracy wyszukiwania. Inne
wartości wybierają poziom 1. Użyj `Lz4.encode_raw`, gdy otaczający format
dostarcza już ramkowanie, a czytnik oczekuje pojedynczego bloku.

`Brotli.encode` akceptuje poziomy od 0 do 11 i używa 22-bitowego okna. Wyższe
poziomy umożliwiają większą tablicę wyszukiwania i krótsze dopasowania. Poziom
spoza zakresu wybiera wartość 4. Użyj
`Brotli.encode_with(input, level, window_bits, out)`, aby ustawić okno od 10 do
24 bitów. Inne ustawienia okna wybierają wartość 22.

`Zstd.encode` używa bloków surowych, serii powtarzanego bajtu oraz dopasowań do
wcześniejszych bajtów. Zapisuje co najwyżej jedno dopasowanie na skompresowany
blok. Poziomy 1–5 oraz 6–22 wybierają dwa rozmiary tablicy wyszukiwania. Poziomy
ujemne aż do −131072 wybierają mniejszą tablicę, z krokiem wyszukiwania
ograniczonym do 64 bajtów. Poziom 0 i wartości spoza tego zakresu wybierają
poziom 3. Koder pomija opcjonalną sumę kontrolną treści. Numery poziomów nie
oznaczają takiego samego współczynnika kompresji jak w innych koderach.

## Struktura modułów {#module-layout}

| Moduł | Typy i operacje |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Współdzielony koder i dekoder DEFLATE z ramkowaniem gzip i zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` oraz `Brotli.decode`. |
| `core.compress.mod_zstd` | Ramki Zstandard, surowa historia oraz wytrenowane słowniki. |
| `core.compress.mod_lz4` | Ramki LZ4 i surowe bloki. |

Implementacje w Verum używają CRC32 dla gzip, Adler-32 dla zlib, XXH32 dla LZ4
oraz XXH64 dla ramek Zstandard. Zależności każdego natywnego pliku wykonywalnego
należy sprawdzać oddzielnie.

## Wybór algorytmu {#algorithm-selection}

`Algorithm` zawiera `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` oraz
`Identity`. `content_encoding()` zwraca token HTTP;
`Algorithm.from_content_encoding(&Text)` analizuje tokeny bez rozróżniania
wielkości liter i zwraca `Maybe.None` dla nieznanego tokena.

| Algorytm | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

Funkcja pomocnicza mapuje niejednoznaczny token `deflate` na surowy `Deflate`.
Gdy protokół wymaga ramkowania zlib, wybierz jawnie `Algorithm.Zlib`.

## Protokół i dyspozycja {#protocol-and-dispatch}

`Codec` deklaruje powiązaną stałą `ALGORITHM` oraz metody `encode` i `decode`.
Kodowanie przyjmuje poziom; dekodowanie przyjmuje limit wyjścia. Obie metody
przyjmują wycinek bajtów i mutowalną listę wyjściową oraz zwracają liczbę
dopisanych bajtów poprzez `Result<Int, CompressError>`. Wbudowane typy jednostkowe
kodeków (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) udostępniają
`ALGORITHM`, `encode` i `decode` jako elementy własne, a nie poprzez bloki
`implement Codec for ...`.

Przekaż `Algorithm` do wolnych funkcji `encode` i `decode`, aby wybrać kodek w
czasie wykonania. Przy `Algorithm.Identity` obie funkcje dopisują bajty
wejściowe do istniejącego bufora docelowego. Dekodowanie wymaga dodatniego
limitu. Jeśli wejście go przekroczy, dopasuj
`CompressError.OutputTooLarge { limit }`, aby odczytać przekazany limit. Bufor
docelowy nadal zawiera dokładnie swoje poprzednie bajty.

## Zobacz też {#see-also}

- [Pakowanie archiwów](/pl/docs/stdlib/archive) — nazwane wpisy wewnątrz zdekodowanych bajtów.
- [Formaty kodowania](/pl/docs/stdlib/encoding) — reprezentacja danych, w tym JSON i Base64.
- [Sieć](/pl/docs/stdlib/net) — integracje HTTP i warstwa transportowa.
- [Implementacja dekodera](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)

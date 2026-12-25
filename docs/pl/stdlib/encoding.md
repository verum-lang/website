---
title: encoding
description: "Kodowanie i serializacja danych (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "pl"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/pl/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Warstwa 4.7 — Kodowanie i serializacja danych**

Napisane w czystym języku Verum kodery i dekodery dla każdego formatu
przewodowego, po który zwykle sięga kod produkcyjny. Moduł obejmuje
kodowania tekstowe (JSON, Base64/32/58, hex, PEM), binarne formaty
przewodowe (CBOR, MessagePack, DER, varint) oraz kluczowe dla
interoperacyjności podformaty „kanoniczne” i „wskaźnikowe” budowane na ich
bazie.

## Podmoduły {#submodules}

| Podmoduł | Przeznaczenie | Odnośnik |
|----------|---------------|-----------|
| `encoding.json` | Parsowanie JSON do `JsonValue` oraz serializacja | RFC 8259 |
| `encoding.jsonb` | Binarna koperta JSON z prefiksem wersji | `core.encoding.jsonb` |
| `encoding.value` | Konwersja między JSON a wspólnym typem `Value` | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme (deterministyczne do podpisywania) | RFC 8785 |
| `encoding.json_pointer` | Składnia ścieżek do wyszukiwania podwartości JSON | RFC 6901 |
| `encoding.json_patch` | Transformacje dokumentów JSON Patch | RFC 6902 |
| `encoding.bson` | Kodek binarnych dokumentów JSON | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Binarny koder/dekoder MessagePack | spec.md |
| `encoding.base64` | Base64 (+ wariant bezpieczny w URL) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (bez uwzględniania wielkości liter, walidacja bitów końcowych) | RFC 4648 §6 |
| `encoding.base58` | Base58 w stylu Bitcoina + Base58Check | Satoshi |
| `encoding.hex` | Koder heksadecymalny małymi literami + dekoder | RFC 4648 §8 |
| `encoding.pem` | Tekstowa koperta PEM dla obiektów DER | RFC 7468 |
| `encoding.varint` | Varinty 1–9-bajtowe SQLite oraz 1/2/4/8-bajtowe QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128** (w stylu Protocol Buffers, little-endian) znajduje się razem ze swoim
formatem przewodowym w `core.protobuf.wire`, zamiast być tutaj powielanym.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` implementuje `PartialEq`. Tablice są porównywane element po elemencie
w kolejności. Obiekty porównują swoje klucze i odpowiadające im wartości niezależnie
od kolejności wstawiania. Napisy są porównywane według swojej zawartości Unicode.
Operacja `test` w JSON Patch korzysta z tego samego porównania.
[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` i `JsonFloat` porównują się jako równe, gdy reprezentują tę samą liczbę.
Na przykład liczba całkowita `9007199254740993` różni się od wartości binary64
`9007199254740992.0`. Bezpośrednio skonstruowane `JsonFloat(Float.nan())`
jest nierówne samemu sobie, także wewnątrz tablicy lub obiektu. Kod generyczny
porównujący wartości JSON może wymagać `PartialEq`.

`parse` wczytuje kompletny dokument i odrzuca końcową zawartość, komentarze,
końcowe przecinki oraz napisy w pojedynczym cudzysłowie. Powtórzone klucze obiektów
zachowują ostatnią wartość. `decode` jest aliasem dla `parse`; `encode` jest
aliasem dla `stringify`.

`parse_strict` dodaje podany przez wywołującego limit bajtów i odrzuca powtórzone
zdekodowane klucze błędem `DuplicateKey`, wliczając zapisy takie jak `"name"` oraz
`"\u006eame"` w tym samym obiekcie. Stosuje tę regułę do obiektów zagnieżdżonych;
ten sam klucz w oddzielnych obiektach jest dozwolony. Limit zlicza całe źródło
UTF-8, wraz z białymi znakami i sekwencjami ucieczki, przed skonstruowaniem napisów
lub kontenerów JSON. Zbyt duży dokument zwraca `DocumentTooLarge`; ujemny limit
zwraca `InvalidLimit`. Limit zerowy nie dopuszcza żadnego niepustego dokumentu.

Oba parsery pełnych dokumentów zachowują limity zagnieżdżenia, długości napisów
oraz kolekcji. `parse_value` wczytuje jedną wartość i dopuszcza końcową zawartość,
lecz nie zwraca ani pozostałego wejścia, ani przesunięcia. Nie jest to przyrostowy
parser zdarzeniowy.

Parsowanie buduje drzewo wartości na własność. Napisy używają pamięci `Text`;
tablice i obiekty używają pamięci `List` i `Map`. Parser nie ma gwarancji braku
alokacji. Jego wynikiem zawsze jest `JsonValue`: adnotacja rekordu ani
`@derive(Deserialize)` nie zmienia zwracanego typu parsera. Zobacz
[książkę kucharską JSON](/pl/docs/cookbook/json) w sprawie jawnej walidacji pól.

`decode_bytes` konstruuje tekst za pomocą `Text.from_utf8_lossy` przed wywołaniem
`parse`. Gdy niepoprawny UTF-8 musi zostać odrzucony, zwaliduj bajty przez
`Text.from_utf8` i obsłuż ten błąd przed wywołaniem `parse_strict`.

`stringify` tworzy zwarte wyjście w `Text`; `stringify_pretty` używa stałego
wcięcia o długości dwóch spacji. Żadna z funkcji nie przyjmuje odbiornika strumieniowego
(writer sink) ani opcji formatowania. Składowe obiektów podążają za kolejnością
iteracji po mapie, bez kanonicznego sortowania kluczy. Przed serializacją sprawdź
skończoność wartości zmiennoprzecinkowych; serializator zwraca `Text` bez wyniku
błędu walidacji.

`JsonError` udostępnia pola `kind`, `message`, `line`, `column` oraz `byte_offset`.
Wiersze i kolumny parsera zaczynają się od jedynki. Kolumna zlicza bajty UTF-8
od początku swojego wiersza. Przesunięcie bajtowe zaczyna się od zera i liczy od
początku całego wejścia. Diagnostyka zduplikowanego klucza wskazuje otwierający
cudzysłów powtórzonego klucza. Błąd na końcu wejścia może mieć przesunięcie równe
długości wejścia.

Wywołujący mogą konstruować i aktualizować te rekordy diagnostyczne. Walidacja
pól na poziomie aplikacji może używać oddzielnej diagnostyki dla własnych reguł.
Publiczne sygnatury oraz zachowanie parsera są zdefiniowane w
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` konwertuje obiekty JSON na wpisy `VMap` w kolejności iteracji
mapy źródłowej. Zagnieżdżone obiekty i tablice zachowują swoją zawartość.
`to_json(&value)` zwraca `Result` i zgłasza błąd konwersji dla bajtów, UUID,
wartości decimal128, znaczników czasu (timestamps) oraz wartości rozszerzeń.

Jeśli `VMap` powtarza nazwę obiektu, `to_json` zwraca `CeDuplicateMapKey(name)`.
Funkcja `encode_value` z JSONB przekazuje ten błąd w `JbeBadValue`.
`to_json_lossy` zachowuje ostatnią wartość dla każdej powtórzonej nazwy.
`to_json_lossy(&value)` reprezentuje znaczniki czasu jako całkowitą liczbę
milisekund. Dane binarne zapisuje małymi literami szesnastkowo z prefiksem
`bytes:`, `uuid:`, `decimal:` lub `ext(tag):`. Na przykład bajty
`[0_u8, 15_u8, 160_u8, 255_u8]` dają napis JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 alfabet bezpieczny w URL
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

Domyślny koder emituje dopełnienie `=`. Wariant bezpieczny w URL używa `-_`
zamiast `+/` i pomija dopełnienie (przyjazny dla sieci Web).

### Kanoniczność {#canonicality}

Oba dekodery wymuszają regułę bitów końcowych z RFC 4648 §3.5:
nieużywane młodsze bity ostatniego znaku muszą być zerowe. Oba odrzucają
również niekanoniczne kształty dopełnienia — wiele różnych danych wejściowych
dekodujących się do tych samych bajtów stanowi powierzchnię podatności na
modyfikowalność (malleability) przy porównywaniu tokenów JWT / tokenów uprawnień,
więc dekodery traktują niekanoniczne dopełnienie jako `Base64Error.InvalidPadding`:

| `n % 4` | Standardowe `decode` | Bezpieczne w URL `decode_url` |
|---------|----------------------|-------------------------------|
| 0 | akceptowane (pełny blok) | akceptowane |
| 1 | `InvalidLength` | `InvalidLength` (wiszący ogon) |
| 2 | wymaga `==` (`AABB==`); odrzuca `AA` | akceptuje `AA` (bez dopełnienia) **lub** `AA==`; odrzuca `AA=` (kształt pośredni) |
| 3 | wymaga `=` (`AAA=`); odrzuca `AAA` | akceptuje `AAA` (bez dopełnienia) **lub** `AAA=`; odrzuca `AAA==` |

Wejście bezpieczne w URL z wadliwym kształtem dopełnienia (takim jak `AA=` lub `AAA==`)
jest odrzucane z błędem `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // małe litery
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Dekoder niewrażliwy na wielkość liter, koder małymi literami (zgodnie z RFC 4648 §8).

## `varint` — w stylu SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Postać big-endian 1–9-bajtowa używana w całym formacie plików SQLite (zob.
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
w sekcji „Varint”). Bajty 1–8 przenoszą 7 bitów danych + bit kontynuacji
w MSB; bajt 9 (jeśli występuje) przechowuje pozostałe 8 bitów bez bitu
kontynuacji. Pokryty jest pełny zakres i64 ze znakiem — wartości ujemne
używają postaci 9-bajtowej, ponieważ ich najstarszy bit jest zawsze ustawiony,
w przeciwieństwie do LEB128, które najpierw stosuje kodowanie zig-zag.

Błędy (`VarintErrorKind`):

| Rodzaj | Kiedy |
|--------|-------|
| `Truncated` | Bufor wejściowy kończy się w środku varinta lub przed bajtem 9 |
| `Overflow` | Zarezerwowane na przyszłe rozszerzenia; żadne wejście i64 go nie wywołuje |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` wymaga unikalnych nazw składowych JSON. Powtórzony klucz jest
odrzucany nawet wtedy, gdy jeden z zapisów używa sekwencji ucieczki Unicode.
Obiekty kanoniczne sortują nazwy swoich składowych według jednostek kodowych
UTF-16, wliczając obiekty zagnieżdżone.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

Deterministyczna serializacja JSON wymagana w procesach podpisywania —
wyjście identyczne co do bajtu niezależnie od kolejności wstawiania kluczy do mapy,
tak aby podpisujący i weryfikujący uzyskali identyczne dane wejściowe.

| Reguła | §   | Efekt |
| ------ | --- | ----- |
| Klucze posortowane według jednostki kodowej UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Brak białych znaków | 3.2.4 | postać zwarta |
| Liczby zmiennoprzecinkowe o wartości całkowitej ulegają zwinięciu | 3.2.2.1 | `1.0` → `1` |
| Minimalne sekwencje ucieczki w napisach | 3.2.1 | tylko `"`, `\`, U+0000..U+001F |

Używane przez JWS-on-JSON, W3C Verifiable Credentials, DID, zdarzenia
pokoi Matrix oraz podpisane manifesty budowania.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Znaki spoza płaszczyzny podstawowej (U+10000+) są przed porównaniem dekodowane
do par surogatów UTF-16, dzięki czemu porządek sortowania odpowiada postaci
`JSON.stringify(sorted)` używanej przez inne implementacje JCS. Wartości
`NaN` / ±Inf zwracają `UnsupportedValue` — JSON nie potrafi ich reprezentować.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Składnia ścieżek do wskazywania konkretnej podwartości wewnątrz dokumentu JSON.
Podstawa dla JSON Patch (RFC 6902), `$ref` w OpenAPI, przechodzenia po schematach
JSON Schema oraz transformacji operacyjnych CRDT.

| Token | Przykład | Znaczenie |
| ----- | -------- | --------- |
| `""` | korzeń | cały dokument |
| `"/foo"` | `document["foo"]` | właściwość o podanej nazwie |
| `"/foo/0"` | `document["foo"][0]` | indeks tablicy |
| `"/a~1b"` | `document["a/b"]` | znak `/` zapisany z ucieczką |
| `"/m~0n"` | `document["m~n"]` | znak `~` zapisany z ucieczką |

Interfejs buildera do programowego konstruowania ścieżek:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` zwraca `Maybe.Some(Int)` dla obu głównych typów
całkowitoliczbowych CBOR, gdy zdekodowana wartość mieści się w `Int`.
Pozostałe typy wartości oraz liczby całkowite spoza zakresu zwracają
`Maybe.None`. Ładunek ujemnej liczby całkowitej równy zero reprezentuje −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Zwarty, samoopisowy format binarny używany przez COSE (RFC 9052),
CWT (RFC 8392), poświadczenia WebAuthn, ładunki IoT / CoAP oraz
własny nagłówek pamięci podręcznej biblioteki standardowej Verum na dysku.

Pokrycie typów: liczby całkowite bez znaku/ujemne, ciągi bajtów, napisy
tekstowe, tablice, mapy, wartości otagowane, wartości logiczne/null/undefined,
liczby zmiennoprzecinkowe połowicznej/pojedynczej/podwójnej precyzji. Dekoder
akceptuje formy o długości określonej i nieokreślonej; koder emituje wyłącznie
formy o długości określonej (zgodnie z zaleceniem §4.1). Ładunki f16/f32 są
rozszerzane do f64 przez dokładną co do bitu konwersję ręczną — bez zależności
od intrynsyka rzutowania zmiennoprzecinkowego.

Zniekształcony napis tekstowy zwraca `CborError.InvalidUtf8`. Każdy fragment
napisu o nieokreślonej długości musi zawierać kompletne skalary Unicode.
Rozdzielenie bajtów jednego skalara między fragmenty również zwraca ten błąd.

`encode_canonical` sortuje klucze map według leksykograficznej kolejności
zakodowanych bajtów na potrzeby deterministycznego podpisywania (forma
wymagana przez COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Binarna alternatywa dla JSON używana przez Redis RESP3, adapter MySQL
firmy Pinterest, PyPy oraz biblioteki msgpack w Erlangu / Rubym / Pythonie.
Pełne pokrycie typów: nil / bool / int (zakres u64 / i64 z kodowaniem
najmniejszego kontenera) / float32 / float64 / str / bin / array /
map / ext. Koder automatycznie dobiera najbardziej zwartą formę przewodową
dla każdej wartości; dekoder obsługuje każdy wariant stały oraz o długości
8/16/32.

Zagnieżdżenie jest strzeżone limitem `MAX_MSGPACK_NESTING = 128`; patologiczne
dane wejściowe zwracają `NestingTooDeep` zamiast przepełniać stos. Nadmiarowe
bajty po kompletnej wartości zwracają `TrailingBytes` — brak cichego
częściowego parsowania.

Dekodowanie zniekształconego ładunku napisu zwraca `MsgPackError.InvalidUtf8`.
Ładunki binarne zachowują dowolne bajty, włącznie z 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 alfabet standardowy
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 alfabet ExtendedHex
};
```

Alfabet standardowy `A-Z` + `2-7`, niewrażliwy na wielkość liter podczas
dekodowania, dopełniany znakami `=` do wielokrotności 8 znaków. Alfabet
ExtendedHex `0-9` + `A-V` (używany przez haszowane nazwy właścicieli NSEC3
— zachowuje porządek sortowania zgodny z bazowymi bajtami).

### Kanoniczność {#canonicality-1}

Walidacja bitów końcowych: nieużywane młodsze bity ostatniego kwintetu
MUSZĄ być zerowe (niezerowe → `TrailingBits`). Ponadto dekodery odrzucają
niekanoniczne liczby znaków dopełnienia. RFC 4648 §6 ustala
`pad ∈ {0, 1, 3, 4, 6}` (kodowanie 5 / 4 / 3 / 2 / 1 bajtów); inne liczby
pozwalałyby atakującemu sfałszować wiele różnych zakodowań tego samego
sekretu TOTP lub adresu onion przez przełączanie nieużywanych rzeczywistych
znaków. Dekodery sygnalizują takie przypadki jako `Base32Error.InvalidLength(pad)`:

| pad | Poprawne | Zakodowane bajty |
|-----|----------|------------------|
| 0 | tak | 5 (pełny blok) |
| 1 | tak | 4 |
| 2 | **nie** | niekanoniczne |
| 3 | tak | 3 |
| 4 | tak | 2 |
| 5 | **nie** | niekanoniczne |
| 6 | tak | 1 |
| 7, 8 | **nie** | niekanoniczne |

`decode_no_pad` / `decode_hex_no_pad` akceptują dane wejściowe w stylu kodów QR,
które pomijają dopełnienie — używane do udostępniania sekretów TOTP (Google
Authenticator). Zsyntetyzowane dopełnienie zawsze trafia do zbioru kanonicznego,
więc obowiązuje ta sama bramka walidacji.

## `base58` — w stylu Bitcoina {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(pomija `0`, `O`, `I`, `l`, aby uniknąć pomyłek człowieka przy kopiowaniu
i wklejaniu). Początkowe bajty zerowe odwzorowują się na wiodące znaki `1`
(klasyczna reguła Bitcoina). `encode_check` / `decode_check` dopisują 4-bajtowy
sufiks podwójnego SHA-256 — przekłamanie jednego znaku ma prawdopodobieństwo
2^-32 przejścia weryfikacji.

Używane w starszych adresach Bitcoina (P2PKH / P2SH), kluczach publicznych
Solany, kluczach StrKey w Stellar, identyfikatorach CID v0 w IPFS oraz
subadresach Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` koduje i dekoduje oznaczone bloki. Każdy `PemBlock`
udostępnia swoją etykietę oraz zdekodowane bajty. `encode_block` oraz
`encode_bundle` zawijają Base64 co 64 znaki.

`decode_all` waliduje pakiet i zwraca wszystkie bloki w kolejności wejścia.
`decode_one` również waliduje pakiet i zwraca jego pierwszy blok.
Do odczytów przyrostowych utwórz `PemReader` za pomocą `PemReader.new(&text)`.
Każde wywołanie `next_block()` zwraca blok, koniec wejścia lub `PemError`.
Czytnik pomija tekst preambuły oraz podczas odczytu każdego bloku sprawdza
dopasowanie etykiet, dane Base64 i limity rozmiaru.

## `der` {#der}

`DerReader.peek_tag()` zwraca następny znacznik ASN.1 i zachowuje kursor.
`read_tag_length()` zwraca znacznik oraz długość ładunku i przesuwa kursor
do pierwszego bajtu ładunku. Literał `Tag` ma trzy publiczne pola: `class_`
przechowuje `TagClass`, `constructed` jest bitem konstrukcji, a `number`
jest zdekodowanym numerem znacznika `UInt32`.

`DerReader.new(input)` kopiuje wycinek wejściowy do posiadanej listy bajtów.
Użyj `position()`, aby sprawdzić bieżące przesunięcie bajtowe czytnika.
Parser w innym module może skonstruować rekord `DerError` z polami `kind`,
`position` i `message`, a także odczytać te pola, gdy dekoder zwróci błąd.

`read_utc_time()` i `read_generalized_time()` sprawdzają datę gregoriańską,
porę dnia oraz końcowy znacznik UTC. Sparsowany `DerTime` udostępnia
`unix_seconds()`. Lata UTCTime od 50 do 99 odnoszą się do 1950–1999,
a lata od 00 do 49 do 2000–2049. Daty sprzed 1970 roku dają ujemne znaczniki
czasu Unix. Wywołujący X.509 mogą użyć `CertValidity.unix_bounds()` do odczytu
obu domkniętych krańców przedziału.

`DerReader.skip_element()` konsumuje jeden pełny znacznik, długość i ładunek.
Obcięty element zwraca `DerError`. Zdekodowany `BitString` ma metodę
`into_parts()`, która zwraca jego bajty oraz liczbę nieużywanych bitów
w ostatnim bajcie.

## Przykład — konwersja dwukierunkowa JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Przykład — kodowanie tokena bearer {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```

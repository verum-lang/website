---
title: Parsowanie i walidacja JSON
description: "Parsowanie tekstu w czasie wykonania do JsonValue, walidacja pól aplikacji oraz budowanie wyjścia JSON."
locale: "pl"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/pl/docs/cookbook/json"
---

# Parsowanie i walidacja JSON {#parse-and-validate-json}

Moduł `core.encoding.json` parsuje tekst w czasie wykonania do `JsonValue` —
jawnego drzewa wartości null, wartości logicznych, liczb, napisów, tablic
i obiektów. Zdekoduj to drzewo do rekordów swojej aplikacji, sprawdzając
potrzebne pola.

Funkcje `parse` i `parse_strict` nie są generycznymi deserializatorami.
Żadna z nich nie przyjmuje parametru typu ani nie zwraca Twojego rekordu na
podstawie adnotacji typu. Protokoły `Serialize` i `Deserialize` opisują
osobny interfejs serializacji; ich derywowanie nie zamienia `json.parse(&text)`
w konwersję na rekord.

## Szybki start {#quick-start}

Parsuj JSON ściśle z ograniczeniem rozmiaru w bajtach, potwierdź serializację
w obie strony za pomocą `stringify` i sprawdź, czy powtarzające się klucze
obiektu są odrzucane:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Parsowanie dokumentu {#parse-a-document}

Użyj `parse_strict`, gdy kontrakt wejścia wymaga ograniczenia rozmiaru
dokumentu oraz odrzucania powtarzających się kluczy w obiektach:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Limit zlicza całe źródło UTF-8 w bajtach, wliczając białe znaki oraz
sekwencje ucieczki. Parser odrzuca zbyt duży dokument przed zbudowaniem
napisów i kontenerów JSON. Nie ogranicza to jednak alokacji wykonanych
przez warstwę wejścia, zanim dostarczy ona wartość `Text`.

Wykrywanie duplikatów porównuje zdekodowane klucze wewnątrz każdego obiektu.
Na przykład `{"name": 1, "\u006eame": 2}` zostaje odrzucone; ten sam klucz
w dwóch sąsiednich obiektach jest dozwolony. Sprawdzane są również obiekty
zagnieżdżone. Oba punkty wejścia dla pełnych dokumentów odrzucają nadmiarową
treść na końcu, komentarze oraz końcowe przecinki (trailing commas).

Punkt wejścia zapewniający zgodność `parse(source: &Text)` nie nakłada
dostarczanego przez wywołującego limitu bajtów dokumentu i zachowuje ostatnią
wartość przy powtórzonym kluczu. Funkcja `decode` działa w ten sam sposób.
Wszystkie te punkty wejścia zachowują wbudowane w implementację limity
zagnieżdżenia, długości napisów i rozmiarów kolekcji.

Dla danych sieciowych o ograniczonym rozmiarze napływających jako `&[Byte]`
użyj `decode_bytes_strict(bytes, max_bytes)` — odrzuca niepoprawne UTF-8
na dokładnej pozycji bajtowej, egzekwuje `max_bytes` i odmawia zduplikowanych
zdekodowanych kluczy obiektów. Możesz także zwalidować UTF-8 z góry za
pomocą `Text.from_utf8(bytes)` przed wywołaniem `parse_strict`. Natomiast
`decode_bytes` stosuje stratną konwersję UTF-8 oraz parser zapewniający
zgodność.

## Jawne dekodowanie typu rekordowego {#decode-a-typed-record-explicitly}

Poniższy dekoder wymaga, aby `host` było napisem, a `port` liczbą całkowitą
od 1 do 65535. Rozdziela on błędy składniowe od błędów schematu. Dodatkowe
pola obiektu są w tym przykładzie ignorowane; dodaj sprawdzanie dozwolonych
kluczy, jeśli Twój kontrakt wejścia ich zabrania.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Przykładowo `{"host":"localhost","port":8080}` ma oczekiwany kształt.
`{"host":"localhost","port":"8080"}` nie przechodzi sprawdzenia liczby
całkowitej, a brakujące pole `port` daje inny błąd schematu. Sprawdzenie
zakresu należy do `parse_config`; parser JSON nie zna reguł dotyczących
portów w aplikacji.

Wartości domyślne, zmienione nazwy kluczy, rekordy zagnieżdżone oraz obsługę
nieznanych pól określasz w swoim dekoderze. Samo pomyślne sparsowanie JSON
nie ustanawia żadnej z tych polityk.

## Odczyt wartości dynamicznych {#read-dynamic-values}

Zachowaj wartość jako `JsonValue`, gdy jej kształt jest ustalany w czasie
wykonania. Akcesory zwracają `Maybe` (a `is_null()` zwraca `Bool`), co
pozwala jawnie obsłużyć brakujące wartości lub wartości niewłaściwego rodzaju:

| Akcesor | Wynik |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; wyłącznie wariant całkowitoliczbowy |
| `as_float()` | `Maybe<Float>`; konwertuje również wariant całkowitoliczbowy |
| `as_string()` | `Maybe<Text>`; klonuje zawartość napisu |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Eksportowane są również mutowalne akcesory `as_array_mut()` i
`as_object_mut()` wraz z aliasem `JsonMap` dla `Map<Text, JsonValue>`.

`core.base.data.parse_json(input: Text)` jest osobnym parserem zwracającym
`Result<Data, DataError>`. `Data` i `JsonValue` mają różne warianty oraz
akcesory. Parser JSON nie dostarcza konwersji rekordowej `Data.try_into<User>()`;
użyj jawnego podejścia dekodującego powyżej albo osobno zaimplementowanego
deserializatora.

## Budowanie wyjścia JSON {#build-json-output}

Zbuduj wartość `JsonValue` i przekaż ją do `stringify`, `encode` (aliasu
dla `stringify`) lub `stringify_pretty`. Kontynuując przykład `ServerConfig`
powyżej:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Konstruktory `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` oraz `json_object` opakowują odpowiadające im warianty wartości.
`json_number` to druga nazwa konstruktora zmiennoprzecinkowego.

Oba serializatory zwracają kompletny obiekt `Text`. Ładne formatowanie używa
stałego wcięcia o szerokości dwóch spacji; nie ma parametru strumienia
wyjściowego (writer-sink) ani opcji formatowania. Zapisz zwrócony tekst
przez wybrane API wejścia/wyjścia.

## Obsługa błędów parsera {#handle-parser-errors}

`JsonError` jest rekordem. Odczytaj jego pola `line`, `column`, `byte_offset`
oraz `message`, aby uzyskać diagnostykę, albo dopasuj `kind` dla konkretnej
polityki obsługi. Pozycje wiersza i kolumny są numerowane od 1 (przy czym
kolumny zliczają bajty źródła), a `byte_offset` jest liczony od 0 od
początku wejścia.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

Ścisły parser dodaje następujące rodzaje błędów do wspólnych błędów składni
i limitów:

| Rodzaj | Znaczenie |
|---|---|
| `DuplicateKey` | Zdekodowany klucz obiektu powtarza się w tym samym obiekcie |
| `DocumentTooLarge` | Długość źródła w bajtach przekracza `max_bytes` |
| `InvalidLimit` | `max_bytes` jest ujemne |

Pusty dokument nadal kończy parsowanie niepowodzeniem. Limit zero bajtów
nie dopuszcza żadnego niepustego dokumentu JSON. Błędy schematu, takie jak
brakujące pole aplikacji, są obsługiwane przez dekoder, podobnie jak
`ConfigError.Schema` powyżej; nie są to warianty `JsonErrorKind`.

## Przetwarzanie JSON Lines {#process-json-lines}

Parsowanie buduje całe drzewo wartości. W tym module nie ma parsera zdarzeń
JSON ani strumieniowego serializatora. W przypadku JSON Lines wydziel i
ogranicz każdą kompletną linię w warstwie wejścia, a następnie parsuj po
jednej linii naraz:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Obsłuż puste linie zgodnie ze swoim formatem pliku. Każda zaakceptowana
linia daje `JsonValue`; następnie zastosuj swój dekoder rekordu. Parsowanie
jednej linii naraz ogranicza dokument przekazywany do parsera, ale czytnik
wejścia również potrzebuje własnego limitu długości linii.

`parse_value` akceptuje początkową wartość, po której następuje dalsze
wejście. Jego wynik nie zawiera liczby skonsumowanych bajtów ani kursora,
więc nie zapewnia przyrostowego podziału strumienia na ramki.

## Szczegóły reprezentacji {#representation-details}

- **Pamięć:** sparsowane napisy posiadają własną pamięć `Text`; tablice
  i obiekty posiadają pamięć `List` i `Map`. Nie zakładaj parsowania bez
  alokacji.
- **Liczby:** `JsonInt` przechowuje `Int`; zapisy dziesiętne i wykładnicze
  używają `JsonFloat`. Token całkowitoliczbowy wykraczający poza zakres
  `Int` przechodzi na liczbę zmiennoprzecinkową, co może powodować utratę
  precyzji. Waliduj dokładne wymagania liczbowe jawnie.
- **Wyjście zmiennoprzecinkowe:** JSON nie posiada wartości `NaN` ani
  nieskończoności. Zweryfikuj skończoność przed serializacją; `stringify`
  zwraca `Text` bez wyniku błędu dla takich wartości.
- **Kolejność w obiektach:** serializacja podąża za kolejnością iteracji
  mapy i nie sortuje kluczy. Nie używaj zwykłego wyjścia `stringify` jako
  kanonicznego JSON dla podpisów kryptograficznych.

Te API czasu wykonania są zdefiniowane w
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
[Literały znakowane](/pl/docs/language/tagged-literals) korzystają z osobnej
ścieżki kompilatora; ich walidacja nie uruchamia się podczas parsowania
wartości `Text` w czasie wykonania.

## Zobacz także {#see-also}

- [Referencja kodowania](/pl/docs/stdlib/encoding) — wartości JSON, punkty
  wejścia i inne formaty danych.
- [Biblioteka bazowa](/pl/docs/stdlib/base) — osobne interfejsy `Data`,
  `Serialize` i `Deserialize`.
- [Narzędzia tekstowe](/pl/docs/stdlib/text) — konwersje tekstu i UTF-8.

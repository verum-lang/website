---
sidebar_position: 7
title: Cache
description: "Abstrakcyjny podsystem pamięci podręcznej — protokół CacheBackend, modele wartości i błędów, typowane funkcje pomocnicze oraz adapter Redis."
status: regression-only
locale: "pl"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/pl/docs/stdlib/cache"
---

# `core.cache` — abstrakcyjny podsystem pamięci podręcznej {#core-cache-abstract-cache-subsystem}

`core.cache` udostępnia niezależny od backendu interfejs pamięci podręcznej.
Odbiorcy programują względem protokołu `CacheBackend` i wybierają konkretny
adapter (obecnie `RedisCacheAdapter` oparty na `core.redis`) w momencie
konstrukcji.

Oddziela to *co* przechowujesz w pamięci podręcznej (powierzchnię protokołu) od
*gdzie* to się znajduje (implementacji backendu), pozwalając kodowi wywołującemu
zachować niezależność od konkretnego magazynu.

## Struktura modułu {#layout}

| Plik | Zawartość |
|---|---|
| `mod.vr` | Re-eksporty publiczne (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, typowane funkcje pomocnicze) |
| `types.vr` | Protokół `CacheBackend`, modele wartości/TTL/błędów oraz generyczne funkcje pomocnicze |
| `adapters/mod.vr` | Moduł zbiorczy adapterów |
| `adapters/redis.vr` | `RedisCacheAdapter` oparty na `core.redis` |

Dyscyplina kompozycji: adaptery nie implementują ponownie zagadnień na
poziomie protokołu. Delegują do bazowego podsystemu ogólnego przeznaczenia
(takiego jak `core.redis` dla Redisa) i eksponują wyłącznie powierzchnię
o kształcie `CacheBackend`. Dodatkowe backendy trafiają do
`core/cache/adapters/<nazwa>.vr` bez konieczności zmian u wywołujących.

## Model wartości {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // surowy ładunek bajtów
    | TextValue(Text)                // łańcuch UTF-8 (zwykle JSON)
    | Counter(Int)                   // licznik monotoniczny — atomowe INCR/DECR
    | StringSet(List<Text>);         // zbiór łańcuchów (tagowanie / grupy unieważniania)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // bez wygasania
    | Seconds(Int { >= 1 })          // wygaś po N sekundach
    | Millis(Int { >= 1 });          // dokładność subsekundowa

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` eksportuje także trzy funkcje pomocnicze do inspekcji wartości i TTL:

- `cache_value_kind(&CacheValue) -> Text` — zwraca `"Bytes"`, `"TextValue"`,
  `"Counter"` lub `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — zwraca `Maybe.None` dla
  `Persistent`, zaokrągla `Millis` w górę do pełnych sekund przez `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — zwraca `Maybe.None` dla
  `Persistent` albo czas trwania w milisekundach w przeciwnym razie.

Uwaga dotycząca wierności backendu: w `RedisCacheAdapter` metoda `set` koduje
`Bytes`, `TextValue` (UTF-8) oraz `Counter` (tekst dziesiętny) do wartości
łańcuchowych Redisa, a `get` / `mget` zwracają zapisane wartości jako
`CacheValue.Bytes`. Przekazanie `CacheValue.StringSet` do
`RedisCacheAdapter.set` lub `set_if_absent` zwraca `CacheError.Encoding`; dla
zbiorów Redisa użyj bezpośrednio `core.redis.commands.sadd`.

## Model błędów {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // klucz nieobecny lub wygasł
    | Network(Text)                                          // osiągalność backendu
    | Encoding(Text)                                         // serializacja / deserializacja
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // wartość przekroczyła limit backendu
    | InvalidKey(Text)                                       // klucz narusza ograniczenia backendu
    | Backend(Text);                                         // ogólny błąd specyficzny dla backendu
```

Backend zgłasza oczekiwany oraz znaleziony typ w publicznych polach `expected`
oraz `found` wariantu `CacheError.TypeMismatch`. `RedisCacheAdapter` konwertuje
`RedisError.TypeMismatch` z zachowaniem obu pól, odwzorowuje `NotFound` oraz
`Network` bezpośrednio i opakowuje błędy `Auth`, `InvalidReply`, `RedirectLoop`
oraz `Backend` w `CacheError.Backend`.

`Display` oraz `Debug` formatują każdy wariant na potrzeby logowania.

## Protokół CacheBackend {#cachebackend-protocol}

Każdy konkretny backend implementuje te osiem prymitywów `async`:

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| Prymityw | Przeznaczenie |
|---|---|
| `get(&self, key)` | Pobierz wartość po kluczu; `Maybe.None`, jeśli nieobecny lub wygasł |
| `set(&self, key, value, ttl)` | Zapisz wartość z TTL; zastępuje istniejący wpis |
| `set_if_absent(&self, key, value, ttl)` | Zapisz tylko wtedy, gdy klucz jest nieobecny; zwraca `true` po zapisaniu |
| `delete(&self, key)` | Usuń klucz; zwraca liczbę usuniętych kluczy (`0` lub `1`) |
| `mget(&self, keys)` | Pobierz wiele kluczy; zwraca po jednym wpisie na klucz w kolejności żądania |
| `incr_by(&self, key, delta)` | Atomowy przyrost licznika; tworzy wartość początkową `0`, jeśli nieobecny |
| `expire(&self, key, ttl)` | Zaktualizuj TTL (`Persistent` usuwa wygasanie); `false`, jeśli klucz jest nieobecny |
| `ping(&self)` | Podróż kontrolna sprawdzająca kondycję |

Operacje wyższego poziomu są udostępniane jako samodzielne generyczne funkcje
`async` w `core.cache` (a nie jako domyślne metody protokołu):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (wykonuje `get`, a następnie `delete`, gdy wpis jest obecny)

Skonstruuj `RedisCacheAdapter` (`core.cache.adapters.redis`) za pomocą
`from_client(client: RedisClient)` lub
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>`.
Zauważ, że `RedisCacheAdapter.set_if_absent` wywołuje `set_nx`, a następnie
`pexpire`, gdy zażądano skończonego TTL (dwa polecenia Redisa zamiast jednego
`SET ... NX PX`).

## Status {#status}

| Plik | Status | Uwagi |
|---|---|---|
| `mod.vr` | **undocumented** | Wyłącznie re-eksporty |
| `types.vr` | **regression-only** | Protokół, model wartości/błędów oraz funkcje pomocnicze — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | Deleguje do `core.redis` |

## Kontrakt adaptera dla nowych backendów {#adapter-contract-for-new-backends}

Aby dodać backend `XYZ`:

1. Dodaj `core/cache/adapters/xyz.vr`.
2. Zaimplementuj `CacheBackend` dla `XyzAdapter`.
3. Deleguj do `core.xyz` (podsystemu ogólnego przeznaczenia) w zakresie zagadnień
   na poziomie protokołu — puli połączeń, ponowień i redakcji danych wrażliwych.
4. Udostępnij wyłącznie metody o kształcie `CacheBackend`.
5. Dodaj test regresyjny w `core-tests/cache/xyz/`, który sprawdza pełny
   zestaw prymitywów na zaślepce backendu.

Protokół `CacheBackend` stanowi granicę: wywołujący pozostają rozdzieleni od
wybranego adaptera, a każdy adapter skupia się na tłumaczeniu wywołań
`CacheBackend` na swojego klienta bazowego.

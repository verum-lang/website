---
sidebar_position: 27
title: storage
description: "Abstrakcyjny podsystem magazynu obiektów — protokół ObjectStore + konkretne adaptery (obecnie kompatybilne z S3; w przyszłości GCS / Azure Blob / lokalny system plików)."
status: regression-only
locale: "pl"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/pl/docs/stdlib/storage"
---

# `core.storage` — Abstrakcyjny podsystem magazynu obiektów {#core-storage-abstract-object-storage-subsystem}

`core.storage` udostępnia niezależny od backendu interfejs magazynu obiektów
(w stylu S3: get / put / head / delete / list / presign). Konsumenci
programują względem protokołu `ObjectStore` i wybierają konkretny
adapter w momencie konstrukcji.

Ta sama dyscyplina kompozycji co w `core.cache` i `core.search`:
zagadnienia na poziomie protokołu (metadane obiektów, błędy, opcje) znajdują się
w `types.vr`; adaptery delegują pracę do kodu specyficznego dla silnika
(`core.storage.s3` dla dowolnego backendu kompatybilnego z S3: AWS S3, MinIO,
Cloudflare R2, Wasabi, Backblaze B2; w przyszłości adaptery dla GCS, Azure Blob,
lokalnego systemu plików).

## Układ {#layout}

| Plik | Zawartość |
|---|---|
| `mod.vr` | re-eksporty |
| `types.vr` | protokół `ObjectStore` + model Metadata / Error / Options |
| `s3/` | adapter kompatybilny z S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Metadane obiektu i opcje żądań {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
zwraca `Result<ObjectMetadata, StorageError>`. Backend dostarcza liczbę bajtów
równą zero lub większą oraz czas modyfikacji typu `Rfc3339Time`. Wywołujący odczytują je za pomocą
`content_length()` i `last_modified()`. Pozostałe akcesory to `key()`,
`content_type()`, `etag()` oraz `user_metadata()`. Wartość ETag należy traktować jako
nieprzezroczystą wartość dostarczoną przez backend.

Listowanie S3 odczytuje rozmiar i czas modyfikacji z usługi. Operacje PUT, GET
i HEAD raportują obecnie zegar klienta jako czas modyfikacji. Zakresowy
GET raportuje liczbę bajtów ciała odpowiedzi. HEAD raportuje zero, gdy
usługa pomija nagłówek Content-Length.

`UserMetadata` przechowuje wartości tekstowe pod nazwami niewrażliwymi na wielkość liter ASCII.
`insert("Owner", "first")` oraz `insert("OWNER", "second")` odnoszą się do tego samego
wpisu. Użyj `get(&name)` do wyszukiwania lub `as_map()` do iteracji tylko do odczytu.
Adapter S3 dodaje prefiks `x-amz-meta-` podczas przesyłania.

| Żądanie | Konstrukcja i ograniczenia |
|---|---|
| PUT | `put_options_default()` wybiera `application/octet-stream`. Ustaw `content_type`, `user_metadata`, `if_none_match` dla zapisów tylko przy tworzeniu lub `if_match_etag` dla warunkowego nadpisania. |
| GET | `get_options_default()` żąda całego obiektu. `with_range(start, end_inclusive)` akceptuje `0 <= start <= end_inclusive` i zwraca `Result`. Odczytaj zakres za pomocą `byte_range()` i ustaw `if_none_match` dla warunku ETag. |
| LIST | `ListOptions.new(max_keys)` akceptuje wartości od 1 do 1000. Pola opcjonalne to `prefix`, `delimiter` oraz `continuation_token`. `max_keys()` zwraca ustawiony limit. |
| Presign | `PresignOptions.new(method, expires_seconds)` akceptuje wartości od 1 do 604800 sekund. Dostępne metody to `Get`, `Put`, `Head` i `Delete`. `presign_options_get(seconds)` zwraca ten sam sprawdzony wynik dla żądania GET. Nadpisania parametrów zapytania trafiają do `extra_query`. |

`ListPage.objects` zawiera metadane obiektów, a `ListPage.common_prefixes`
zawiera grupy wybrane przez separator (delimiter). Przekaż nieprzezroczysty `next_token`
z powrotem w kolejnym wywołaniu. `None` kończy listowanie.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Błędy magazynu {#storage-errors}

`StorageError.InvalidOptions` niesie powód odrzucenia nieprawidłowego zakresu, rozmiaru strony
lub czasu wygaśnięcia. Ujemna długość obiektu zwrócona przez adapter daje
`StorageError.Backend`. Pozostałe warianty to `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict` oraz
`ChecksumMismatch { expected, computed }`. S3 mapuje kody HTTP 409 i 412 przy
warunkowym żądaniu PUT na `Conflict`.

## Protokół ObjectStore {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` buforuje `List<Byte>` w pojedynczym żądaniu. `delete` jest idempotentne w
S3. `head_bucket` wysyła żądanie gotowości na poziomie zasobnika (bucket). `presign` oblicza
lokalnie ograniczony czasowo adres URL za pomocą SHA-256 i HMAC-SHA-256.

Zbuduj klienta S3 za pomocą `s3_config(endpoint, region, bucket, credentials)`
oraz `s3_client(config, http)`. Domyślnie zasobnik jest umieszczany w nazwie hosta.
Użyj `config.with_path_style(true)`, aby umieścić zasobnik w ścieżce dla bramki (gateway).
Klucze obiektów są surowym tekstem. Klient koduje ich bajty UTF-8,
zachowuje ukośniki i używa wynikowej ścieżki oraz authority zarówno dla
adresu URL, jak i jego podpisu. Dosłowny znak procentu w kluczu jest kodowany jako
`%25`. Ustawienia warstwy transportowej należą do dostarczonego `HttpClient`.

W przypadku niestandardowych żądań funkcja `core.storage.s3.signing.sign_request` zwraca
`SignedHeaders`. Użyj `as_map()`, aby je podejrzeć, lub `apply_to(&mut headers)`,
aby je dołączyć. Dostarcz nagłówek `host` pisanymi małymi literami oraz znacznik czasu UTC w
postaci `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` konstruuje
poświadczenia. `with_session_token(token)` dodaje token STS do danych wejściowych
podpisu. Podpisy nagłówków i zapytań są weryfikowane względem opublikowanych przykładów
S3: [przykład z nagłówkami](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
oraz [przykład z ciągiem zapytania](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Status {#status}

| Plik | Status | Uwagi |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — sprawdza konstrukcję publiczną, wyszukiwanie metadanych, paginację i nieprawidłowe dane wejściowe. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — wektory GET dla nagłówków i adresów presigned, binarny PUT podpisany sesją i nieprawidłowe dane wejściowe podpisu; status w inwentarzu to `unverified`. |

## Kontrakt adaptera dla nowych backendów {#adapter-contract-for-new-backends}

1. Dodaj `core/storage/<backend>/` z plikiem `mod.vr`.
2. Zaimplementuj `ObjectStore` dla `<Backend>Adapter`.
3. Mapuj natywne błędy backendu na warianty `StorageError`. Użyj
   `StorageError.Backend(msg)` w przypadkach niemających mapowania — nigdy
   nie połykaj błędów po cichu.
4. Udostępnij paginację opartą na tokenie kontynuacji poprzez `ListPage.next_token`;
   jedno pełne wywołanie listowania po stronie backendu na wywołanie `list()`. NIGDY
   nie buforuj całego zbioru kluczy po stronie serwera.
5. Dodaj test regresyjny w `core-tests/storage/<backend>/`,
   ćwiczący całą powierzchnię protokołu względem zaślepki (stub) backendu,
   która zwraca zarówno poprawne odpowiedzi, jak i błędy usługi.

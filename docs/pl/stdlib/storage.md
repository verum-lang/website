---
sidebar_position: 27
title: storage
description: "Niezależny od backendu podsystem magazynu obiektów — protokół ObjectStore, metadane i opcje żądań, taksonomia StorageError, bezpieczny wątkowo adapter MemoryObjectStore oraz klient SigV4 kompatybilny z S3."
status: partial
status_detail: "Typy protokołu ObjectStore, adapter pamięciowy MemoryObjectStore, zachowanie klienta S3 oraz wektory podpisywania SigV4 są pokryte w interpreterze w core-tests/storage/{types,memory,s3/client,s3/signing}; integracja z działającym zdalnym S3 oraz równoważność natywnego AOT pozostają śledzone."
locale: "pl"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/pl/docs/stdlib/storage"
---

# `core.storage` — Magazyn obiektów {#core-storage-object-storage}

`core.storage` udostępnia niezależny od backendu interfejs magazynu obiektów na
poziomie **Ring 5 (domain)**, obejmujący pojedyncze operacje `put`, `get`,
`head`, `delete`, stronicowane za pomocą tokena kontynuacji `list`, sprawdzanie
gotowości zasobnika `head_bucket` oraz lokalne, ograniczone czasowo podpisywanie
`presign`.

Kod aplikacji komponuje się względem protokołu `ObjectStore` i wybiera konkretny
adapter w momencie konstruowania — albo bezsieciowy, bezpieczny wątkowo
`MemoryObjectStore` (`core.storage.memory`, reeksportowany w korzeniu), albo
`S3Client<C>` w `core.storage.s3` dla AWS S3, MinIO, Cloudflare R2, Wasabi,
Backblaze B2 oraz innych bramek kompatybilnych z S3.

Typy protokołu, konstruktory opcji oraz `MemoryObjectStore` należy montować z korzenia (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`), a prymitywy klienta i podpisywania S3 z `core.storage.s3` lub `core.storage.s3.signing`.

## Szybki start {#quick-start}

### Czyste opcje obiektów i konstruktor konfiguracji S3 (uruchamialne bez zasobnika) {#pure-storage-options}

```verum
mount core.storage.{
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, s3_config};

fn main() {
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    assert(get_options_default().with_range(0, 1023).is_ok());
    assert(get_options_default().with_range(100, 50).is_err());
    assert(presign_options_get(900).is_ok());

    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let _cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    assert_eq(put_opts.content_type, "text/plain");
    print(f"storage ok: ct={put_opts.content_type}, owner={put_opts.user_metadata.get(&\"Owner\").unwrap()}\n");
}
```

### Wysyłanie, pobieranie i podpisywanie żądań tymczasowych (presign) za pomocą `S3Client` {#s3-client-upload}

```verum
mount core.net.http.HttpClient;
mount core.storage.{
    GetOptions, ListOptions, ObjectStore, PutOptions, StorageError,
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, S3Client, s3_client, s3_config};

async fn upload_and_share<C: HttpClient>(http: C) -> Result<Text, StorageError> {
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    let store: S3Client<C> = s3_client(cfg, http);

    // 1. Zweryfikuj osiągalność zasobnika i poświadczenia przy starcie.
    store.head_bucket().await?;

    // 2. Wyślij z warunkiem wstępnym tylko-tworzenia i metadanymi użytkownika bez rozróżniania wielkości liter.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Pobieranie zakresowe (włączne przesunięcia bajtowe).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. Synchroniczny lokalny adres GET podpisany SigV4 (ważny przez 15 minut).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Stronicowanie za pomocą `list()` {#paginating-list}

Przejdź przez wszystkie strony pod prefiksem, przekazując `page.next_token` z powrotem do `ListOptions.continuation_token`, aż otrzymasz `Maybe.None`:

```verum
mount core.storage.{ListOptions, ObjectStore, StorageError};

async fn count_prefix<S: ObjectStore>(store: &S, prefix: Text) -> Result<Int, StorageError> {
    let mut total = 0;
    let mut token: Maybe<Text> = Maybe.None;
    loop {
        let mut opts = ListOptions.new(1000)?;
        opts.prefix = Maybe.Some(prefix.clone());
        opts.continuation_token = token;
        let page = store.list(&opts).await?;
        total = total + page.objects.len();
        match page.next_token {
            Maybe.Some(next) => { token = Maybe.Some(next); }
            Maybe.None => break,
        }
    }
    Result.Ok(total)
}
```

## Wybór API magazynu obiektów {#choosing-an-object-storage-api}

| Potrzeba | API | Uwagi |
| --- | --- | --- |
| Niezależna od backendu logika aplikacji operująca na blobach i prefiksach | Protokół `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Oddziela kod biznesowy od konkretnego adaptera chmurowego lub testowego |
| Szybkie, deterministyczne testy jednostkowe i integracyjne bez I/O sieciowego | `MemoryObjectStore` (`core.storage`) | Bezpieczny wątkowo adapter pamięciowy implementujący pełną powierzchnię `ObjectStore` |
| Zasobniki AWS S3, MinIO, Cloudflare R2, Backblaze B2 lub Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP w czystym Verum + podpisywanie SigV4; obsługuje punkty końcowe path-style oraz virtual-host |
| Bezpośrednie, ograniczone czasowo wysyłanie/pobieranie z przeglądarki lub klienta bez proxy | `store.presign(&key, &presign_options_get(ttl))` | Synchroniczne lokalne generowanie adresów URL SigV4 z jawnymi granicami TTL |
| Lokalne pliki POSIX/Windows lub ustrukturyzowane tabele relacyjne | [`core.io`](/pl/docs/stdlib/io) / [`core.database`](/pl/docs/stdlib/database) | Wybierz I/O systemu plików dla dysków lokalnych oraz Spindle dla transakcyjnych danych SQL |

## Struktura modułu {#module-layout}

| Moduł | Eksporty |
| --- | --- |
| `core.storage` | Główne reeksporty `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, opcji, `ListPage` oraz domyślnych konstruktorów. |
| `core.storage.types` | Definicja protokołu, nośniki metadanych, walidowane konstruktory opcji oraz `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — bezpieczny wątkowo (`Mutex`, `Send`, `Sync`), bezsieciowy adapter `ObjectStore`. |
| `core.storage.s3` | Reeksportuje `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` i `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` oraz implementacja `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` oraz reeksportowane `AwsCredentials` (z `core.security.aws_credentials`). |

## Protokół `ObjectStore` {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(
        &self,
        key:     &Text,
        data:    &List<Byte>,
        options: &PutOptions,
    ) -> Result<ObjectMetadata, StorageError>;

    async fn get(
        &self,
        key:     &Text,
        options: &GetOptions,
    ) -> Result<(ObjectMetadata, List<Byte>), StorageError>;

    async fn head(&self, key: &Text) -> Result<ObjectMetadata, StorageError>;

    async fn delete(&self, key: &Text) -> Result<(), StorageError>;

    async fn list(&self, options: &ListOptions) -> Result<ListPage, StorageError>;

    fn presign(
        &self,
        key:     &Text,
        options: &PresignOptions,
    ) -> Result<Text, StorageError>;

    async fn head_bucket(&self) -> Result<(), StorageError>;
};
```

:::note{title="presign jest synchroniczne"}
Sześć metod `ObjectStore` wykonuje sieciowe operacje I/O i jest oznaczonych jako `async fn`, podczas gdy `presign` jest **synchroniczną** funkcją `fn`: oblicza ograniczony czasowo podpisany adres URL lokalnie przy użyciu SHA-256 i HMAC-SHA-256 bez komunikacji sieciowej.
:::

- `put` przesyła zbuforowaną listę `List<Byte>` w pojedynczym żądaniu.
- `delete` jest idempotentne i kończy się sukcesem nawet wtedy, gdy klucz nie istnieje.
- `head_bucket` bada istnienie zasobnika i poprawność poświadczeń (odpowiednie dla kontroli gotowości przy uruchamianiu).

## Metadane i opcje żądań {#metadata-and-request-options}

### `UserMetadata` i `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` wyprowadza `Eq` i `Debug` (oraz ręczne `Clone`) i normalizuje klucze metadanych przez wyszukiwanie z użyciem małych liter ASCII: `insert("Owner", "a")`, po którym następuje `insert("OWNER", "b")`, aktualizuje ten sam wpis.

| Typ / Metoda | Sygnatura | Opis |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Tworzy pustą mapę metadanych bez rozróżniania wielkości liter. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Zapisuje `value` pod `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Wyszukiwanie bez rozróżniania wielkości liter. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Pożycza znormalizowaną mapę klucz-wartość. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Waliduje `content_length >= 0` (odrzucając wartości ujemne błędem `StorageError.Backend`). |
| Akcesory `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Pożyczają lub odczytują przechowywane pola metadanych (`@derive(Eq, Clone, Debug)`). `last_modified()` zwraca `Maybe.None`, gdy odpowiedź usługi nie zawiera znacznika czasu modyfikacji (na przykład przy operacji `put` służącej wyłącznie do zapisu). `etag` należy traktować jako nieprzezroczysty token backendu. |

### Typy opcji i stronicowanie {#option-types-and-pagination}

| Typ | Konstruktor / Metody | Pola i ograniczenia |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Publiczne `content_type` (domyślnie `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (warunek tylko-tworzenia `If-None-Match: *`), `if_match_etag: Maybe<Text>` (nadpisanie z optymistyczną współbieżnością). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Prywatne `range` (wymaga `0 <= start <= end_inclusive`, w przeciwnym razie `InvalidOptions`); publiczne `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Publiczne `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; prywatne `max_keys: Int { >= 1, <= 1000 }` (wartość spoza zakresu zwraca `InvalidOptions`). |
| `ListPage` | *(literał rekordu)* | Publiczne `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None`, gdy listowanie zostało wyczerpane). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Publiczne `method: PresignMethod`, `extra_query: Map<Text, Text>`; prywatne `expires_seconds: Int { >= 1, <= 604800 }` (od 1 sekundy do 7 dni). |

Stronicowanie przekazuje `previous.next_token` bezpośrednio do kolejnego `ListOptions`:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Taksonomia błędów {#error-taxonomy}

`StorageError` implementuje `Display`, `Debug`, `Clone`, `PartialEq` i `Eq` (równość strukturalna między wariantami i ładunkami):

| Wariant | Ładunek | Znaczenie |
| --- | --- | --- |
| `NotFound` | `(Text)` | Obiekt lub zasobnik nie istnieje (S3 HTTP 404 dla `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Błąd autoryzacji lub poświadczeń (S3 HTTP 403 dla `put`, `head_bucket`). |
| `Network` | `(Text)` | Błąd transportu lub `HttpClient`. |
| `InvalidKey` | `(Text)` | Klucz narusza ograniczenia nazewnicze backendu. |
| `InvalidOptions` | `(Text)` | Nieprawidłowy zakres bajtów, `max_keys`, `expires_seconds`, URL punktu końcowego lub nazwa zasobnika. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Ładunek przekracza limit pojedynczego żądania backendu. |
| `Conflict` | `(Text)` | Warunek wstępny nie został spełniony (S3 HTTP 409 lub 412 przy warunkowym `put`). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Niezgodność skrótu integralności. |
| `Backend` | `(Text)` | Niezmapowany błąd HTTP, błąd podpisywania, ujemna długość lub zniekształcona odpowiedź XML. |

## Adapter pamięciowy (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` zapewnia bezpieczny wątkowo (`Mutex`, `Send`, `Sync`), bezsieciowy adapter `ObjectStore` do przechowywania w pojedynczym procesie, lokalnego tworzenia oprogramowania oraz deterministycznego testowania offline generycznego kodu `S: ObjectStore`.

- **Warunki wstępne i tagi ETag:** `put` odrzuca puste klucze błędem `StorageError.InvalidKey`, egzekwuje `if_none_match` (tylko tworzenie) oraz `if_match_etag` (optymistyczna współbieżność) błędem `StorageError.Conflict`, oblicza deterministyczne szesnastkowe tagi ETag SHA-256, zapisuje znaczniki czasu UTC `Rfc3339Time` w `last_modified` oraz zachowuje `UserMetadata` bez rozróżniania wielkości liter.
- **Zakresy i warunkowe GET:** `get` egzekwuje warunkowe `if_none_match` (`Conflict`, gdy ETag jest zgodny) oraz włączne zakresy bajtów RFC 7233 (`with_range(start, end_inclusive)`), raportując pełną długość obiektu w `ObjectMetadata.content_length()`.
- **Stronicowanie i hierarchia:** `list` zwraca klucze w porządku leksykograficznym, obsługuje `prefix`, zwija prefiksy hierarchii pod `delimiter` do zdeduplikowanego `common_prefixes` oraz stronicuje za pomocą `max_keys` i `continuation_token` / `next_token`.
- **Presign i cykl życia:** `presign` synchronicznie emituje `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (wraz z posortowanymi parametrami `extra_query`). Metody pomocnicze obejmują `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` oraz `Debug`.

```verum
mount core.storage.{
    MemoryObjectStore, ObjectStore, get_options_default, put_options_default,
};

async fn local_storage_example() {
    let store = MemoryObjectStore.with_bucket("artifacts".to_text());
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain".to_text();
    put_opts.if_none_match = true;

    let payload: List<Byte> = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let meta = store.put(&"v1/hello.txt".to_text(), &payload, &put_opts).await.unwrap();
    assert_eq(meta.content_length(), 5);

    let range = get_options_default().with_range(0, 1).unwrap();
    let (_, slice) = store.get(&"v1/hello.txt".to_text(), &range).await.unwrap();
    assert_eq(slice.len(), 2);
}
```

## Adapter kompatybilny z S3 i SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` i `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Element | Sygnatura | Opis |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Długoterminowe poświadczenia IAM (`Debug` wypisuje `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Dołącza token sesji STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Pożycza identyfikator klucza dostępu. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Tworzy konfigurację S3 domyślnie używającą adresowania virtual-hosted (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Włącza adresowanie path-style (`<endpoint>/<bucket>/<key>`) dla MinIO lub bramek S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Konstruuje adapter `ObjectStore` oparty na `http`. |

Klucze obiektów są przekazywane jako surowy tekst: `S3Client` jednokrotnie koduje procentowo bajty UTF-8, zachowuje separatory `/`, koduje dosłowne `%` jako `%25` oraz stosuje dokładnie ten sam autorytet i kanoniczną ścieżkę zarówno do wychodzącego URL żądania, jak i do podpisu SigV4. Przy wysyłaniu wpisy `UserMetadata` są dołączane z prefiksem nagłówka `x-amz-meta-`; przy `get` i `head` nagłówki odpowiedzi `x-amz-meta-*` są pozbawiane prefiksu i odtwarzane w `ObjectMetadata.user_metadata()`.

Metadane odpowiedzi zachowują autorytatywne wartości usługi: nagłówki `Last-Modified` są parsowane ściśle jako znaczniki czasu RFC 9110/7231 IMF-fixdate (odrzucając nieprawidłowe daty błędem `StorageError.Backend` oraz zwracając `Maybe.None` w razie ich braku — na przykład w odpowiedziach na operacje `put` służące wyłącznie do zapisu — bez generowania lokalnego czasu zegarowego). `head` wymaga prawidłowego nagłówka `Content-Length`, dzięki czemu brak długości jest odróżniany od obiektu zerobajtowego, a zakresowe odpowiedzi `get` ze statusem `206 Partial Content` parsują `Content-Range`, aby raportować pełną długość obiektu zamiast długości wycinka.

### Niskopoziomowe podpisywanie AWS Signature V4 (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Dla niestandardowych żądań AWS REST poza `ObjectStore` należy wywoływać bezpośrednio pomocniki SigV4 (zweryfikowane względem wektorów testowych AWS dla [uwierzytelniania nagłówkowego](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) oraz [uwierzytelniania w zapytaniu](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Element | Sygnatura | Uwagi |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Wymaga wpisu `"host"` małymi literami w `req_headers` oraz znacznika czasu UTC `YYYYMMDDTHHMMSSZ`. Wytwarza `authorization`, `x-amz-date`, `x-amz-content-sha256` oraz opcjonalny `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Pozwala podejrzeć lub scalić podpisane nagłówki z wychodzącą mapą nagłówków. |
| `presign` *(reeksportowane jako `sigv4_presign` w `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Oblicza parametry zapytania SigV4 (`UNSIGNED-PAYLOAD`, podpisujący `host`) ważne przez `1..=604800` sekund. |

## Bieżące ograniczenia {#current-limitations}

- **Jednorazowe `put`:** `S3Client.put` buforuje całą listę `List<Byte>` w jednym żądaniu HTTP `PUT`; przesyłanie wieloczęściowe (multipart upload) nie jest zaimplementowane.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` i walidacja opcji pokryte w interpreterze. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — bezpieczny wątkowo adapter pamięciowy `ObjectStore` pokryty w interpreterze w zakresie warunków wstępnych, tagów ETag SHA-256, zakresów bajtów, stronicowania z prefiksem/ogranicznikiem oraz podpisywania tymczasowego (presign). |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — wektory nagłówka SigV4, podpisanego wcześniej GET, sesji STS PUT i nieprawidłowych danych wejściowych pokryte w interpreterze. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — adresowanie celów S3, kodowanie kluczy, podpisywanie żądań i zachowanie adaptera `ObjectStore` pokryte w interpreterze. |

## Kontrakt adaptera dla nowych backendów {#adapter-contract-for-new-backends}

1. Umieść adapter w `core/storage/<backend>/` z plikiem `mod.vr` i zaimplementuj `ObjectStore`.
2. Mapuj natywne błędy usługi na warianty `StorageError`, używając `StorageError.Backend(msg)` dla niemapowalnych błędów zamiast ich połykania.
3. Zachowaj stronicowanie oparte na kontynuacji przez `ListPage.next_token` (jedno wywołanie listy backendu na wywołanie `list()` — nigdy nie buforuj całego zasobnika w pamięci).
4. Dodaj zestaw regresyjny w `core-tests/storage/<backend>/` ćwiczący zarówno odpowiedzi pomyślne, jak i błędy względem zaślepki backendu.

## Zobacz także {#see-also}

- [`core.net`](/pl/docs/stdlib/net) — `HttpClient`, `Request`, `Response` oraz kodowanie procentowe URL.
- [`core.security`](/pl/docs/stdlib/security) — `AwsCredentials` i prymitywy kryptograficzne.
- [`core.time`](/pl/docs/stdlib/time) — parsowanie `Rfc3339Time` i podstawowe formatowanie ISO 8601.
- [`core.cache`](/pl/docs/stdlib/cache) — protokół pamięci podręcznej dzielący tę samą dyscyplinę adapterów.
- [`core.search`](/pl/docs/stdlib/search) — protokół wyszukiwania dzielący tę samą dyscyplinę adapterów.

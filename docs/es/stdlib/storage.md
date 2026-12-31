---
sidebar_position: 27
title: storage
description: "Subsistema de almacenamiento de objetos independiente del backend: protocolo ObjectStore, metadatos y opciones de solicitud, taxonomía de StorageError, adaptador MemoryObjectStore seguro para hilos y cliente SigV4 compatible con S3."
status: partial
status_detail: "Los tipos del protocolo ObjectStore, el adaptador en memoria MemoryObjectStore, el comportamiento del cliente S3 y los vectores de firma SigV4 están cubiertos bajo el intérprete en core-tests/storage/{types,memory,s3/client,s3/signing}; la integración remota real con S3 y la paridad AOT nativa siguen en seguimiento."
locale: "es"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/es/docs/stdlib/storage"
---

# `core.storage` — Almacenamiento de objetos {#core-storage-object-storage}

`core.storage` proporciona una interfaz de almacenamiento de objetos
independiente del backend en **Ring 5 (domain)** que cubre `put`, `get`,
`head`, `delete` de un solo disparo, `list` paginado por continuación,
disponibilidad de bucket `head_bucket` y `presign` local con tiempo limitado.

El código de aplicación se compone contra el protocolo `ObjectStore` y
selecciona un adaptador concreto en el momento de la construcción: ya sea
`MemoryObjectStore`, seguro para hilos y sin red (`core.storage.memory`,
reexportado en la raíz), o `S3Client<C>` en `core.storage.s3` para AWS S3,
MinIO, Cloudflare R2, Wasabi, Backblaze B2 y otras pasarelas compatibles con S3.

Monte los tipos del protocolo, los constructores de opciones y
`MemoryObjectStore` desde la raíz
(`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`)
y las primitivas de cliente y firma S3 desde `core.storage.s3` o
`core.storage.s3.signing`.

## Inicio rápido {#quick-start}

### Opciones puras de objetos y constructor de configuración S3 (ejecutable sin un bucket) {#pure-storage-options}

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

### Carga, descarga y prefirma con `S3Client` {#s3-client-upload}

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

    // 1. Verificar disponibilidad del bucket y credenciales al arrancar.
    store.head_bucket().await?;

    // 2. Subir con precondición de solo creación y metadatos de usuario insensibles a mayúsculas.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Descarga por rango (desplazamientos de bytes inclusivos).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. URL prefirmada GET SigV4 local y síncrona (válida durante 15 minutos).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Paginación con `list()` {#paginating-list}

Recorra todas las páginas bajo un prefijo pasando `page.next_token` de vuelta a `ListOptions.continuation_token` hasta obtener `Maybe.None`:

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

## Cómo elegir una API de almacenamiento de objetos {#choosing-an-object-storage-api}

| Necesidad | API | Notas |
| --- | --- | --- |
| Lógica de aplicación independiente del backend sobre blobs y prefijos | Protocolo `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Desacopla el código de negocio de cualquier adaptador concreto en la nube o de pruebas |
| Pruebas unitarias y de integración rápidas y deterministas sin E/S de red | `MemoryObjectStore` (`core.storage`) | Adaptador en memoria seguro para hilos que implementa toda la superficie de `ObjectStore` |
| Buckets de AWS S3, MinIO, Cloudflare R2, Backblaze B2 o Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP y firma SigV4 en Verum puro; admite puntos de conexión *path-style* y *virtual-host* |
| Cargas o descargas directas y limitadas en el tiempo desde navegadores o clientes sin proxy | `store.presign(&key, &presign_options_get(ttl))` | Generación local y síncrona de URL SigV4 con límites explícitos de TTL |
| Archivos locales POSIX/Windows o tablas relacionales estructuradas | [`core.io`](/es/docs/stdlib/io) / [`core.database`](/es/docs/stdlib/database) | Prefiera la E/S del sistema de archivos para discos locales y Spindle para datos SQL transaccionales |

## Estructura de módulos {#module-layout}

| Módulo | Exportaciones |
| --- | --- |
| `core.storage` | Reexportaciones raíz de `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, opciones, `ListPage` y constructores predeterminados. |
| `core.storage.types` | Definición del protocolo, portadores de metadatos, constructores de opciones validadas y `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore`: adaptador de `ObjectStore` sin red y seguro para hilos (`Mutex`, `Send`, `Sync`). |
| `core.storage.s3` | Reexporta `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` y `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` e implementación de `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` y `AwsCredentials` reexportado (desde `core.security.aws_credentials`). |

## Protocolo `ObjectStore` {#objectstore-protocol}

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

:::note{title="presign es síncrono"}
Seis métodos de `ObjectStore` realizan E/S de red y son `async fn`, mientras que
`presign` es una `fn` **síncrona**: calcula localmente una URL firmada con
tiempo limitado usando SHA-256 y HMAC-SHA-256 sin ningún viaje de ida y vuelta
por red.
:::

- `put` sube un `List<Byte>` con búfer en una única solicitud.
- `delete` es idempotente y tiene éxito incluso si la clave no existe.
- `head_bucket` sondea la existencia del bucket y las credenciales (adecuado para comprobaciones de disponibilidad en el arranque).

## Metadatos y opciones de solicitud {#metadata-and-request-options}

### `UserMetadata` y `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` deriva `Eq` y `Debug` (además de `Clone` manual) y normaliza
las claves de metadatos con búsqueda en minúsculas ASCII: `insert("Owner", "a")`
seguido de `insert("OWNER", "b")` actualiza la misma entrada.

| Tipo / Método | Signatura | Descripción |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Crea un mapa de metadatos vacío insensible a mayúsculas. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Almacena `value` bajo `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Búsqueda insensible a mayúsculas. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Toma prestado el mapa normalizado clave-valor. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Valida `content_length >= 0` (rechazando valores negativos con `StorageError.Backend`). |
| Accesores de `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Toma prestados o lee campos de metadatos almacenados (`@derive(Eq, Clone, Debug)`). `last_modified()` devuelve `Maybe.None` cuando la respuesta del servicio no incluye marca de tiempo de modificación (por ejemplo, un `put` de solo escritura). Trate `etag` como un token opaco del backend. |

### Tipos de opciones y paginación {#option-types-and-pagination}

| Tipo | Constructor / Métodos | Campos y restricciones |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Públicos `content_type` (por defecto `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (`If-None-Match: *` de solo creación), `if_match_etag: Maybe<Text>` (sobrescritura con concurrencia optimista). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Privado `range` (exige `0 <= start <= end_inclusive`, de lo contrario `InvalidOptions`); público `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Públicos `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; privado `max_keys: Int { >= 1, <= 1000 }` (fuera de rango devuelve `InvalidOptions`). |
| `ListPage` | *(literal de registro)* | Públicos `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` cuando el listado se agota). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Público `method: PresignMethod`, `extra_query: Map<Text, Text>`; privado `expires_seconds: Int { >= 1, <= 604800 }` (de 1 segundo a 7 días). |

La paginación reenvía `previous.next_token` directamente al siguiente `ListOptions`:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Taxonomía de errores {#error-taxonomy}

`StorageError` implementa `Display`, `Debug`, `Clone`, `PartialEq` y `Eq` (igualdad estructural entre variantes y cargas útiles):

| Variante | Carga útil | Significado |
| --- | --- | --- |
| `NotFound` | `(Text)` | El objeto o bucket no existe (S3 HTTP 404 en `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Fallo de autorización o credenciales (S3 HTTP 403 en `put`, `head_bucket`). |
| `Network` | `(Text)` | Fallo de transporte o de `HttpClient`. |
| `InvalidKey` | `(Text)` | La clave infringe las restricciones de nomenclatura del backend. |
| `InvalidOptions` | `(Text)` | Rango de bytes, `max_keys`, `expires_seconds`, URL de punto de enlace o nombre de bucket inválido. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | La carga útil supera el límite de solicitud única del backend. |
| `Conflict` | `(Text)` | Falló la precondición (S3 HTTP 409 o 412 en `put` condicional). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Discrepancia en el resumen de integridad. |
| `Backend` | `(Text)` | Error HTTP no mapeado, fallo de firma, longitud negativa o respuesta XML malformada. |

## Adaptador en memoria (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` proporciona un adaptador de `ObjectStore` sin red y seguro para hilos (`Mutex`, `Send`, `Sync`) para almacenamiento en un solo proceso, desarrollo local y pruebas deterministas sin conexión de código genérico sobre `S: ObjectStore`.

- **Precondiciones y ETags:** `put` rechaza claves vacías con `StorageError.InvalidKey`, aplica `if_none_match` (solo creación) e `if_match_etag` (concurrencia optimista) con `StorageError.Conflict`, calcula ETags hexadecimales SHA-256 deterministas, registra marcas de tiempo UTC `Rfc3339Time` en `last_modified` y conserva `UserMetadata` insensible a mayúsculas y minúsculas.
- **Rangos y GET condicional:** `get` aplica `if_none_match` condicional (`Conflict` cuando el ETag coincide) y rangos de bytes inclusivos RFC 7233 (`with_range(start, end_inclusive)`), informando la longitud completa del objeto en `ObjectMetadata.content_length()`.
- **Paginación y jerarquía:** `list` devuelve claves en orden lexicográfico, admite `prefix`, agrupa prefijos jerárquicos bajo `delimiter` en `common_prefixes` sin duplicados y pagina con `max_keys` y `continuation_token` / `next_token`.
- **Prefirma y ciclo de vida:** `presign` emite de forma síncrona `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (más los parámetros ordenados de `extra_query`). Entre los métodos auxiliares se incluyen `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` y `Debug`.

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

## Adaptador compatible con S3 y SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` y `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Elemento | Signatura | Descripción |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Credenciales IAM de larga duración (`Debug` muestra `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Adjunta un token de sesión STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Toma prestado el ID de clave de acceso. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Construye una configuración S3 con direccionamiento virtual-hosted por defecto (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Habilita el direccionamiento estilo ruta (`<endpoint>/<bucket>/<key>`) para MinIO o pasarelas S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Construye un adaptador `ObjectStore` respaldado por `http`. |

Las claves de objeto se pasan como texto sin procesar: `S3Client` codifica en
porcentaje los bytes UTF-8 una sola vez, preserva los separadores `/`, codifica
`%` literal como `%25` y aplica exactamente la misma autoridad y ruta canónica
tanto a la URL de solicitud saliente como a la firma SigV4. Al subir, las
entradas de `UserMetadata` se envían con el prefijo de cabecera `x-amz-meta-`;
en `get` y `head`, las cabeceras de respuesta `x-amz-meta-*` se despojan del
prefijo y se restauran en `ObjectMetadata.user_metadata()`.

Los metadatos de respuesta conservan los valores autoritativos del servicio: las cabeceras `Last-Modified` se analizan estrictamente como marcas de tiempo IMF-fixdate de RFC 9110/7231 (rechazando fechas inválidas con `StorageError.Backend` y devolviendo `Maybe.None` cuando están ausentes —como en respuestas `put` de solo escritura— sin fabricar la hora del reloj local). `head` requiere una cabecera `Content-Length` válida para distinguir una longitud ausente de un objeto de cero bytes, y las respuestas `get` por rango `206 Partial Content` analizan `Content-Range` para informar la longitud completa del objeto en lugar de la longitud del fragmento.

### Firma AWS Signature V4 de bajo nivel (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Para solicitudes REST de AWS personalizadas fuera de `ObjectStore`, llame
directamente a los auxiliares SigV4 (verificados frente a los vectores de prueba
de AWS para [autenticación por cabeceras](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
y [autenticación por consulta](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Elemento | Signatura | Notas |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Requiere una entrada `"host"` en minúsculas en `req_headers` y una marca de tiempo UTC `YYYYMMDDTHHMMSSZ`. Produce `authorization`, `x-amz-date`, `x-amz-content-sha256` y opcionalmente `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Inspecciona o fusiona las cabeceras firmadas en un mapa de cabeceras salientes. |
| `presign` *(reexportado como `sigv4_presign` en `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Calcula parámetros de consulta SigV4 (`UNSIGNED-PAYLOAD`, `host` firmante) válidos durante `1..=604800` segundos. |

## Limitaciones actuales {#current-limitations}

- **`put` de un solo disparo:** `S3Client.put` almacena en búfer todo el `List<Byte>` en un único HTTP `PUT`; la carga multiparte no está implementada.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` y validación de opciones cubiertos bajo el intérprete. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — adaptador `ObjectStore` en memoria seguro para hilos cubierto en precondiciones, ETags SHA-256, rangos de bytes, paginación por prefijo/delimitador y prefirma bajo el intérprete. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vectores de cabecera SigV4, GET prefirmado, PUT con sesión STS y entradas inválidas cubiertos bajo el intérprete. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — direccionamiento de destino S3, codificación de claves, firma de solicitudes y comportamiento del adaptador `ObjectStore` cubiertos bajo el intérprete. |

## Contrato de adaptador para nuevos backends {#adapter-contract-for-new-backends}

1. Ubique el adaptador bajo `core/storage/<backend>/` con `mod.vr` e implemente `ObjectStore`.
2. Asigne los errores nativos del servicio a variantes de `StorageError`, usando `StorageError.Backend(msg)` para errores no mapeables en lugar de silenciarlos.
3. Conserve la paginación basada en continuación mediante `ListPage.next_token` (una llamada de listado al backend por invocación de `list()` — nunca almacene un bucket entero en memoria).
4. Añada una suite de regresión bajo `core-tests/storage/<backend>/` que ejercite respuestas tanto de éxito como de error frente a un stub de backend.

## Véase también {#see-also}

- [`core.net`](/es/docs/stdlib/net) — `HttpClient`, `Request`, `Response` y codificación porcentual de URL.
- [`core.security`](/es/docs/stdlib/security) — `AwsCredentials` y primitivas criptográficas.
- [`core.time`](/es/docs/stdlib/time) — análisis de `Rfc3339Time` y formateo básico ISO 8601.
- [`core.cache`](/es/docs/stdlib/cache) — protocolo de caché que comparte la misma disciplina de adaptadores.
- [`core.search`](/es/docs/stdlib/search) — protocolo de búsqueda que comparte la misma disciplina de adaptadores.

---
sidebar_position: 27
title: storage
description: "Subsistema abstracto de almacenamiento de objetos — protocolo ObjectStore + adaptadores concretos (compatible con S3 hoy; GCS / Azure Blob / sistema de archivos local en el futuro)."
status: regression-only
locale: "es"
canonicalId: "stdlib/storage"
canonicalSha256: "fa6f7ba4655c41ed"
slug: "/es/docs/stdlib/storage"
---

# `core.storage` — Subsistema abstracto de almacenamiento de objetos {#core-storage-abstract-object-storage-subsystem}

`core.storage` proporciona una interfaz de almacenamiento de objetos
independiente del backend (get / put / head / delete / list / presign al
estilo de S3). Los consumidores programan contra el protocolo `ObjectStore`
y eligen un adaptador concreto en el momento de la construcción.

La misma disciplina de composición que `core.cache` y `core.search`: los
aspectos propios del protocolo (metadatos de objeto, errores, opciones) viven
en `types.vr`; los adaptadores delegan en código específico del motor
(`core.storage.s3` para cualquier backend compatible con S3: AWS S3, MinIO,
Cloudflare R2, Wasabi, Backblaze B2; futuros adaptadores para GCS, Azure
Blob y sistema de archivos local).

## Estructura {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | reexportaciones |
| `types.vr` | protocolo `ObjectStore` + modelo de Metadatos / Errores / Opciones |
| `s3/` | adaptador compatible con S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Metadatos de objeto y opciones de solicitud {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
devuelve `Result<ObjectMetadata, StorageError>`. Un backend proporciona un
recuento de bytes mayor o igual que cero y una marca de tiempo de
modificación `Rfc3339Time`. Los llamadores los leen con `content_length()`
y `last_modified()`. Los otros métodos de acceso son `key()`,
`content_type()`, `etag()` y `user_metadata()`. Trate el ETag como un valor
opaco proporcionado por el backend.

El listado de S3 lee el tamaño y la hora de modificación desde el servicio.
PUT, GET y HEAD actualmente informan el reloj del cliente como hora de
modificación. Un GET por rango informa el recuento de bytes del cuerpo de la
respuesta. HEAD informa cero cuando el servicio omite Content-Length.

`UserMetadata` almacena valores de texto bajo nombres ASCII sin distinción
entre mayúsculas y minúsculas. `insert("Owner", "first")` e
`insert("OWNER", "second")` apuntan a la misma entrada. Use `get(&name)`
para buscar o `as_map()` para iterar en modo de solo lectura. El adaptador
de S3 añade el prefijo `x-amz-meta-` al subir objetos.

| Solicitud | Construcción y restricciones |
|---|---|
| PUT | `put_options_default()` selecciona `application/octet-stream`. Establezca `content_type`, `user_metadata`, `if_none_match` para escrituras solo de creación, o `if_match_etag` para una sobrescritura condicional. |
| GET | `get_options_default()` solicita el objeto completo. `with_range(start, end_inclusive)` acepta `0 <= start <= end_inclusive` y devuelve un `Result`. Lea el rango con `byte_range()` y establezca `if_none_match` para una condición ETag. |
| LIST | `ListOptions.new(max_keys)` acepta de 1 a 1000. Los campos opcionales son `prefix`, `delimiter` y `continuation_token`. `max_keys()` lee de vuelta el límite. |
| Presign | `PresignOptions.new(method, expires_seconds)` acepta de 1 a 604800 segundos. Los métodos son `Get`, `Put`, `Head` y `Delete`. `presign_options_get(seconds)` devuelve el mismo resultado verificado para GET. Las anulaciones de consulta van en `extra_query`. |

`ListPage.objects` contiene metadatos de objetos y `ListPage.common_prefixes`
contiene los grupos seleccionados por un delimitador. Pase el `next_token`
opaco de vuelta en la siguiente llamada. `None` finaliza el listado.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Errores de almacenamiento {#storage-errors}

`StorageError.InvalidOptions` lleva la razón por la que se rechazó un rango,
un tamaño de página o una expiración inválidos. Una longitud de objeto
negativa proveniente de un adaptador produce `StorageError.Backend`. Los
demás casos son `NotFound`, `AccessDenied`, `Network`, `InvalidKey`,
`TooLarge { size, limit }`, `Conflict` y
`ChecksumMismatch { expected, computed }`. S3 mapea los códigos HTTP 409 y
412 en un PUT condicional a `Conflict`.

## Protocolo ObjectStore {#objectstore-protocol}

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

`put` almacena en búfer un `List<Byte>` en una sola solicitud. `delete` es
idempotente en S3. `head_bucket` emite una solicitud de disponibilidad a
nivel de bucket. `presign` calcula localmente una URL de tiempo limitado
usando SHA-256 y HMAC-SHA-256.

Construya un cliente S3 con `s3_config(endpoint, region, bucket, credentials)`
y `s3_client(config, http)`. El valor predeterminado coloca el bucket en el
nombre de host. Use `config.with_path_style(true)` para colocar el bucket en
la ruta para una pasarela (*gateway*). Las claves de objeto son texto sin
procesar. El cliente codifica sus bytes UTF-8, conserva las barras inclinadas
y utiliza la ruta y autoridad resultantes tanto para la URL como para su
firma. Un signo de porcentaje literal en una clave se codifica como `%25`.
Los ajustes de transporte pertenecen al `HttpClient` proporcionado.

Para solicitudes personalizadas, `core.storage.s3.signing.sign_request`
devuelve `SignedHeaders`. Use `as_map()` para inspeccionarlos o
`apply_to(&mut headers)` para adjuntarlos. Proporcione una cabecera `host`
en minúsculas y una marca de tiempo UTC con formato `YYYYMMDDTHHMMSSZ`.
`AwsCredentials.new(id, secret)` construye las credenciales.
`with_session_token(token)` añade un token STS a las entradas de firma. Las
firmas de cabecera y consulta se verifican frente a los ejemplos publicados
de S3: [ejemplo de cabecera](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
y [ejemplo de consulta](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Estado {#status}

| Archivo | Estado | Notas |
|---|---|---|
| `types.vr` | **regression-only** | Comprobada la construcción pública, búsqueda de metadatos, paginación y entradas inválidas. |
| `s3/signing.vr` | **regression-only** | Vectores de cabecera y GET prefirmado, un PUT binario firmado por sesión y entradas de firma inválidas. |

## Contrato de adaptador para nuevos backends {#adapter-contract-for-new-backends}

1. Añada `core/storage/<backend>/` con `mod.vr`.
2. Implemente `ObjectStore` para `<Backend>Adapter`.
3. Mapee los errores nativos del backend → variantes de `StorageError`. Use
   `StorageError.Backend(msg)` para casos no mapeables; nunca los ignore
   silenciosamente.
4. Exponga la paginación basada en continuación mediante `ListPage.next_token`;
   una llamada de listado completo al backend por cada invocación a `list()`.
   NUNCA almacene en búfer en el servidor el conjunto completo de claves.
5. Añada una prueba de regresión bajo `core-tests/storage/<backend>/` que
   ejercite toda la superficie del protocolo frente a un *stub* de backend
   que devuelva tanto respuestas exitosas como errores de servicio.

---
sidebar_position: 27
title: storage
description: "Subsistema abstrato de armazenamento de objetos — protocolo ObjectStore + adaptadores concretos (compatível com S3 hoje; GCS / Azure Blob / sistema de arquivos local no futuro)."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/pt-br/docs/stdlib/storage"
---

# `core.storage` — Subsistema abstrato de armazenamento de objetos {#core-storage-abstract-object-storage-subsystem}

`core.storage` fornece uma interface de armazenamento de objetos agnóstica ao backend
(no estilo S3: get / put / head / delete / list / presign). Consumidores
programam contra o protocolo `ObjectStore` e escolhem um adaptador
concreto no momento da construção.

Mesma disciplina de composição de `core.cache` e `core.search`:
questões no nível do protocolo (metadados de objeto, erros, opções) ficam em
`types.vr`; adaptadores delegam para código específico do motor (`core.storage.s3`
para qualquer backend compatível com S3: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; futuros adaptadores para GCS, Azure Blob,
sistema de arquivos local).

## Estrutura {#layout}

| Arquivo | O que contém |
|---|---|
| `mod.vr` | reexportações |
| `types.vr` | protocolo `ObjectStore` + modelo de Metadados / Erros / Opções |
| `s3/` | adaptador compatível com S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Metadados de objeto e opções de requisição {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
retorna `Result<ObjectMetadata, StorageError>`. Um backend fornece uma contagem de bytes
maior ou igual a zero e um horário de modificação `Rfc3339Time`. Os chamadores leem esses dados com
`content_length()` e `last_modified()`. Os demais acessores são `key()`,
`content_type()`, `etag()` e `user_metadata()`. Trate a ETag como um valor
opaco fornecido pelo backend.

A listagem S3 lê o tamanho e o horário de modificação a partir do serviço. PUT, GET
e HEAD atualmente relatam o relógio do cliente como horário de modificação. Um GET
com intervalo (ranged GET) relata a contagem de bytes do corpo da resposta. HEAD relata zero quando o
serviço omite Content-Length.

`UserMetadata` armazena valores textuais sob nomes ASCII insensíveis a maiúsculas e minúsculas.
`insert("Owner", "first")` e `insert("OWNER", "second")` endereçam a mesma
entrada. Use `get(&name)` para busca ou `as_map()` para iteração somente leitura.
O adaptador S3 adiciona o prefixo `x-amz-meta-` no envio.

| Requisição | Construção e restrições |
|---|---|
| PUT | `put_options_default()` seleciona `application/octet-stream`. Defina `content_type`, `user_metadata`, `if_none_match` para escritas somente de criação ou `if_match_etag` para uma sobrescrita condicional. |
| GET | `get_options_default()` solicita o objeto inteiro. `with_range(start, end_inclusive)` aceita `0 <= start <= end_inclusive` e retorna um `Result`. Leia o intervalo com `byte_range()` e defina `if_none_match` para uma condição de ETag. |
| LIST | `ListOptions.new(max_keys)` aceita de 1 a 1000. Os campos opcionais são `prefix`, `delimiter` e `continuation_token`. `max_keys()` lê o limite de volta. |
| Presign | `PresignOptions.new(method, expires_seconds)` aceita de 1 a 604800 segundos. Os métodos são `Get`, `Put`, `Head` e `Delete`. `presign_options_get(seconds)` retorna o mesmo resultado verificado para GET. Sobrescritas de query vão em `extra_query`. |

`ListPage.objects` contém metadados de objetos e `ListPage.common_prefixes`
contém os grupos selecionados por um delimitador. Passe o `next_token` opaco
de volta na chamada seguinte. `None` encerra a listagem.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Erros de armazenamento {#storage-errors}

`StorageError.InvalidOptions` carrega o motivo pelo qual um intervalo, tamanho de página
ou expiração inválido foi rejeitado. Um comprimento negativo de objeto vindo de um adaptador produz
`StorageError.Backend`. Os demais casos são `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict` e
`ChecksumMismatch { expected, computed }`. O S3 mapeia HTTP 409 e 412 em
um PUT condicional para `Conflict`.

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

`put` armazena em buffer um `List<Byte>` em uma única requisição. `delete` é idempotente no
S3. `head_bucket` emite uma requisição de prontidão no nível do bucket. `presign` calcula
uma URL com tempo limitado localmente usando SHA-256 e HMAC-SHA-256.

Construa um cliente S3 com `s3_config(endpoint, region, bucket, credentials)`
e `s3_client(config, http)`. O padrão coloca o bucket no nome do host.
Use `config.with_path_style(true)` para colocar o bucket no caminho para um
gateway. As chaves de objeto são texto bruto. O cliente codifica seus bytes UTF-8,
preserva barras e usa o caminho e a autoridade resultantes tanto para a
URL quanto para sua assinatura. Um sinal de porcentagem literal em uma chave é codificado como
`%25`. As configurações de transporte pertencem ao `HttpClient` fornecido.

Para requisições personalizadas, `core.storage.s3.signing.sign_request` retorna
`SignedHeaders`. Use `as_map()` para inspecioná-los ou `apply_to(&mut headers)`
para anexá-los. Forneça um cabeçalho `host` em minúsculas e um timestamp UTC no
formato `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` constrói as
credenciais. `with_session_token(token)` adiciona um token STS às entradas
de assinatura. Assinaturas de cabeçalho e de query são verificadas contra os exemplos
publicados do S3. [Exemplo de cabeçalho](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
e [exemplo de query](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Status {#status}

| Arquivo | Status | Observações |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — construção pública verificada, busca de metadados, paginação e entradas inválidas. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vetores de GET pré-assinado e de cabeçalho, PUT binário assinado por sessão e entradas de assinatura inválidas; o status no inventário é `unverified`. |

## Contrato de adaptador para novos backends {#adapter-contract-for-new-backends}

1. Adicione `core/storage/<backend>/` com `mod.vr`.
2. Implemente `ObjectStore` para `<Backend>Adapter`.
3. Mapeie erros nativos do backend → variantes de `StorageError`. Use
   `StorageError.Backend(msg)` para casos não mapeáveis — nunca
   silencie erros.
4. Exponha paginação baseada em continuação via `ListPage.next_token`;
   uma chamada completa de listagem do backend por invocação de `list()`. NUNCA
   armazene em buffer no lado do servidor o conjunto completo de chaves.
5. Adicione um teste de regressão em `core-tests/storage/<backend>/`
   exercitando toda a superfície do protocolo contra um stub de backend
   que retorne tanto respostas bem-sucedidas quanto erros de serviço.

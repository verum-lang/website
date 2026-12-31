---
sidebar_position: 27
title: storage
description: "Subsistema de armazenamento de objetos agnóstico ao backend — protocolo ObjectStore, metadados e opções de requisição, taxonomia StorageError, adaptador MemoryObjectStore thread-safe e cliente SigV4 compatível com S3."
status: partial
status_detail: "Tipos do protocolo ObjectStore, adaptador em memória MemoryObjectStore, comportamento do cliente S3 e vetores de assinatura SigV4 são cobertos no interpretador em core-tests/storage/{types,memory,s3/client,s3/signing}; a integração com S3 remoto ao vivo e a paridade AOT nativa continuam sendo acompanhadas."
locale: "pt-br"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/pt-br/docs/stdlib/storage"
---

# `core.storage` — Armazenamento de objetos {#core-storage-object-storage}

`core.storage` fornece uma interface de armazenamento de objetos agnóstica ao
backend no **Anel 5 (`domain`)**, cobrindo operações unitárias `put`, `get`,
`head`, `delete`, `list` paginado por continuação, verificação de prontidão de
bucket `head_bucket` e `presign` local com tempo limitado.

O código da aplicação compõe-se contra o protocolo `ObjectStore` e seleciona um
adaptador concreto no momento da construção — seja o `MemoryObjectStore`
thread-safe e sem rede (`core.storage.memory`, reexportado na raiz), seja o
`S3Client<C>` em `core.storage.s3` para AWS S3, MinIO, Cloudflare R2, Wasabi,
Backblaze B2 e outros gateways compatíveis com S3.

Monte os tipos de protocolo, construtores de opção e `MemoryObjectStore` a
partir da raiz (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`)
e as primitivas de cliente/assinatura S3 a partir de `core.storage.s3` ou
`core.storage.s3.signing`.

## Início rápido {#quick-start}

### Opções puras de objeto e construtor de configuração S3 (executável sem um bucket) {#pure-storage-options}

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

### Envio, download e pré-assinatura com `S3Client` {#s3-client-upload}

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

    // 1. Verifica acessibilidade do bucket e credenciais na inicialização.
    store.head_bucket().await?;

    // 2. Envia com pré-condição somente criação e metadados de usuário sem distinção de caixa.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Download por intervalo (deslocamentos em bytes inclusivos).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. URL GET pré-assinada SigV4 síncrona local (válida por 15 minutos).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Paginando com `list()` {#paginating-list}

Percorra todas as páginas sob um prefixo passando `page.next_token` de volta para `ListOptions.continuation_token` até obter `Maybe.None`:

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

## Escolhendo uma API de armazenamento de objetos {#choosing-an-object-storage-api}

| Necessidade | API | Observações |
| --- | --- | --- |
| Lógica de aplicação agnóstica ao backend sobre blobs e prefixos | Protocolo `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Desacopla o código de negócio de qualquer adaptador concreto de nuvem ou de teste |
| Testes unitários e de integração rápidos e determinísticos sem E/S de rede | `MemoryObjectStore` (`core.storage`) | Adaptador em memória thread-safe que implementa toda a superfície de `ObjectStore` |
| Buckets AWS S3, MinIO, Cloudflare R2, Backblaze B2 ou Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP em Verum puro + assinatura SigV4; suporta endpoints path-style e virtual-host |
| Envios/downloads diretos com tempo limitado pelo navegador ou cliente sem proxy | `store.presign(&key, &presign_options_get(ttl))` | Geração local síncrona de URL SigV4 com limites explícitos de TTL |
| Arquivos locais POSIX/Windows ou tabelas relacionais estruturadas | [`core.io`](/pt-br/docs/stdlib/io) / [`core.database`](/pt-br/docs/stdlib/database) | Prefira E/S de sistema de arquivos para discos locais e Spindle para dados SQL transacionais |

## Estrutura do módulo {#module-layout}

| Módulo | Exportações |
| --- | --- |
| `core.storage` | Reexportações na raiz de `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, opções, `ListPage` e construtores padrão. |
| `core.storage.types` | Definição do protocolo, portadores de metadados, construtores validados de opções e `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — adaptador `ObjectStore` thread-safe (`Mutex`, `Send`, `Sync`) e sem rede. |
| `core.storage.s3` | Reexporta `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` e `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` e implementação de `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` e `AwsCredentials` reexportado (de `core.security.aws_credentials`). |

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

:::note{title="presign é síncrono"}
Seis métodos de `ObjectStore` realizam E/S de rede e são `async fn`, enquanto `presign` é uma `fn` **síncrona**: ela calcula localmente uma URL assinada com tempo limitado usando SHA-256 e HMAC-SHA-256 sem nenhuma ida e volta pela rede.
:::

- `put` envia uma `List<Byte>` em buffer em uma única requisição.
- `delete` é idempotente e tem sucesso mesmo que a chave não exista.
- `head_bucket` sonda a existência do bucket e as credenciais (adequado para verificações de prontidão na inicialização).

## Metadados e opções de requisição {#metadata-and-request-options}

### `UserMetadata` e `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` deriva `Eq` e `Debug` (além de `Clone` manual) e normaliza chaves de
metadados com busca em minúsculas ASCII: `insert("Owner", "a")` seguido por
`insert("OWNER", "b")` atualiza a mesma entrada.

| Tipo / Método | Assinatura | Descrição |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Cria um mapa de metadados vazio sem distinção de caixa. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Armazena `value` sob `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Busca sem distinção de caixa. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Empresta o mapa normalizado de chave-valor. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Valida `content_length >= 0` (rejeitando valores negativos com `StorageError.Backend`). |
| Acessadores de `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Emprestam ou leem campos de metadados armazenados (`@derive(Eq, Clone, Debug)`). `last_modified()` retorna `Maybe.None` quando a resposta do serviço não traz carimbo de data/hora de modificação (por exemplo, um `put` somente de escrita). Trate `etag` como um token opaco do backend. |

### Tipos de opção e paginação {#option-types-and-pagination}

| Tipo | Construtor / Métodos | Campos e restrições |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Público `content_type` (padrão `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (somente criação `If-None-Match: *`), `if_match_etag: Maybe<Text>` (sobrescrita por concorrência otimista). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Privado `range` (exige `0 <= start <= end_inclusive`, senão `InvalidOptions`); público `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Público `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; privado `max_keys: Int { >= 1, <= 1000 }` (fora do intervalo retorna `InvalidOptions`). |
| `ListPage` | *(literal de registro)* | Público `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` quando a listagem se esgota). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Público `method: PresignMethod`, `extra_query: Map<Text, Text>`; privado `expires_seconds: Int { >= 1, <= 604800 }` (1 segundo a 7 dias). |

A paginação encaminha `previous.next_token` diretamente para o próximo
`ListOptions`:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Taxonomia de erros {#error-taxonomy}

`StorageError` implementa `Display`, `Debug`, `Clone`, `PartialEq` e `Eq` (igualdade estrutural entre variantes e cargas úteis):

| Variante | Carga útil | Significado |
| --- | --- | --- |
| `NotFound` | `(Text)` | Objeto ou bucket não existe (HTTP 404 do S3 em `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Falha de autorização ou credencial (HTTP 403 do S3 em `put`, `head_bucket`). |
| `Network` | `(Text)` | Falha de transporte ou `HttpClient`. |
| `InvalidKey` | `(Text)` | Chave viola restrições de nomenclatura do backend. |
| `InvalidOptions` | `(Text)` | Intervalo de bytes, `max_keys`, `expires_seconds`, URL de endpoint ou nome de bucket inválidos. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Carga útil excede o limite por requisição única do backend. |
| `Conflict` | `(Text)` | Pré-condição falhou (HTTP 409 ou 412 do S3 em `put` condicional). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Divergência de digest de integridade. |
| `Backend` | `(Text)` | Erro HTTP não mapeado, falha de assinatura, comprimento negativo ou resposta XML malformada. |

## Adaptador em memória (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` fornece um adaptador `ObjectStore` thread-safe (`Mutex`, `Send`, `Sync`) e sem rede para armazenamento em processo único, desenvolvimento local e testes offline determinísticos de código genérico `S: ObjectStore`.

- **Pré-condições e ETags:** `put` rejeita chaves vazias com `StorageError.InvalidKey`, impõe `if_none_match` (somente criação) e `if_match_etag` (concorrência otimista) com `StorageError.Conflict`, calcula ETags hexadecimais SHA-256 determinísticos, registra carimbos de data/hora `last_modified` em UTC (`Rfc3339Time`) e preserva `UserMetadata` sem distinção de caixa.
- **Intervalos e GET condicional:** `get` impõe `if_none_match` condicional (`Conflict` quando o ETag coincide) e intervalos inclusivos de bytes RFC 7233 (`with_range(start, end_inclusive)`), relatando o comprimento completo do objeto em `ObjectMetadata.content_length()`.
- **Paginação e hierarquia:** `list` retorna chaves em ordem lexicográfica, oferece suporte a `prefix`, agrupa prefixos hierárquicos sob `delimiter` em `common_prefixes` sem duplicatas e pagina com `max_keys` e `continuation_token` / `next_token`.
- **Pré-assinatura e ciclo de vida:** `presign` emite de forma síncrona `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (mais parâmetros `extra_query` ordenados). Os métodos de conveniência incluem `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` e `Debug`.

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

## Adaptador compatível com S3 e SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` e `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Item | Assinatura | Descrição |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Credenciais IAM de longa duração (`Debug` renderiza `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Anexa um token de sessão STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Empresta o ID da chave de acesso. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Constrói uma configuração S3 com endereçamento virtual-hosted como padrão (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Habilita endereçamento path-style (`<endpoint>/<bucket>/<key>`) para MinIO ou gateways S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Constrói um adaptador `ObjectStore` respaldado por `http`. |

As chaves de objeto são passadas como texto bruto: `S3Client` codifica bytes
UTF-8 com percent-encoding uma única vez, preserva separadores `/`, codifica `%`
literal como `%25` e aplica exatamente a mesma autoridade e caminho canônico
tanto à URL da requisição de saída quanto à assinatura SigV4. No envio, entradas
`UserMetadata` são enviadas com o prefixo de cabeçalho `x-amz-meta-`; em `get`
e `head`, cabeçalhos de resposta `x-amz-meta-*` têm seu prefixo removido e são
restaurados em `ObjectMetadata.user_metadata()`.

Os metadados de resposta preservam os valores autoritativos do serviço:
cabeçalhos `Last-Modified` são analisados estritamente como timestamps
IMF-fixdate da RFC 9110/7231 (rejeitando datas inválidas com
`StorageError.Backend` e produzindo `Maybe.None` quando ausentes — como em
respostas de `put` somente de escrita — sem fabricar o horário local do
relógio). `head` exige um cabeçalho `Content-Length` válido para que um
comprimento ausente seja distinto de um objeto de zero bytes, e respostas `get`
por intervalo `206 Partial Content` analisam `Content-Range` para relatar o
comprimento completo do objeto em vez do comprimento da fatia.

### Assinatura AWS Signature V4 de baixo nível (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Para requisições REST da AWS personalizadas fora de `ObjectStore`, chame os
auxiliares SigV4 diretamente (verificados contra os vetores de teste da AWS de
[autenticação por cabeçalho](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
e [autenticação por query](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Item | Assinatura | Notas |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Requer uma entrada `"host"` em minúsculas em `req_headers` e timestamp UTC `YYYYMMDDTHHMMSSZ`. Produz `authorization`, `x-amz-date`, `x-amz-content-sha256` e `x-amz-security-token` opcional. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Inspeciona ou mescla os cabeçalhos assinados em um mapa de cabeçalhos de saída. |
| `presign` *(reexportado como `sigv4_presign` em `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Calcula parâmetros de consulta SigV4 (`UNSIGNED-PAYLOAD`, `host` assinante) válidos por `1..=604800` segundos. |

## Limitações atuais {#current-limitations}

- **`put` de disparo único:** `S3Client.put` coloca toda a `List<Byte>` em buffer em um único HTTP `PUT`; envio em múltiplas partes (multipart upload) não está implementado.

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` e validação de opções cobertos no interpretador. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — adaptador `ObjectStore` em memória thread-safe coberto em pré-condições, ETags SHA-256, intervalos de bytes, paginação com prefixo/delimitador e pré-assinatura no interpretador. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vetores de cabeçalho SigV4, GET pré-assinado, PUT de sessão STS e entradas inválidas cobertos no interpretador. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — endereçamento de destino S3, codificação de chaves, assinatura de requisição e comportamento do adaptador `ObjectStore` cobertos no interpretador. |

## Contrato de adaptador para novos backends {#adapter-contract-for-new-backends}

1. Coloque o adaptador em `core/storage/<backend>/` com `mod.vr` e implemente `ObjectStore`.
2. Mapeie erros nativos do serviço para variantes de `StorageError`, usando `StorageError.Backend(msg)` para erros não mapeáveis em vez de silenciá-los.
3. Preserve a paginação baseada em continuação via `ListPage.next_token` (uma chamada de listagem de backend por invocação de `list()` — nunca coloque um bucket inteiro em buffer na memória).
4. Adicione uma suíte de regressão em `core-tests/storage/<backend>/` exercitando tanto respostas de sucesso quanto de erro contra um stub de backend.

## Veja também {#see-also}

- [`core.net`](/pt-br/docs/stdlib/net) — `HttpClient`, `Request`, `Response` e percent-encoding de URL.
- [`core.security`](/pt-br/docs/stdlib/security) — `AwsCredentials` e primitivas criptográficas.
- [`core.time`](/pt-br/docs/stdlib/time) — análise de `Rfc3339Time` e formatação básica ISO 8601.
- [`core.cache`](/pt-br/docs/stdlib/cache) — protocolo de cache que compartilha a mesma disciplina de adaptadores.
- [`core.search`](/pt-br/docs/stdlib/search) — protocolo de busca que compartilha a mesma disciplina de adaptadores.

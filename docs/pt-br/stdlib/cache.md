---
sidebar_position: 7
title: cache
description: "Subsistema de cache agnóstico a backend — protocolo CacheBackend, modelos CacheValue e CacheTtl, auxiliares assíncronos tipados e RedisCacheAdapter sobre core.redis."
status: regression-only
status_detail: "core-tests/cache/types possui cobertura apenas de regressão no interpretador sobre CacheValue, CacheTtl e CacheError; viagens de ida e volta dos adaptadores de memória e Redis permanecem não verificadas."
locale: "pt-br"
canonicalId: "stdlib/cache"
canonicalSha256: "68c09466160fba29"
slug: "/pt-br/docs/stdlib/cache"
---

# `core.cache` — Subsistema abstrato de cache {#core-cache-abstract-cache-subsystem}

`core.cache` define uma interface de cache agnóstica em relação ao backend dividida de forma limpa entre dois anéis:

- **`core.cache` e `core.cache.types`** residem no **Ring 3 (runtime)** — fornecendo o protocolo `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` e auxiliares assíncronos genéricos sem dependência de nenhum armazenamento em rede concreto.
- **`core.cache.adapters`** reside no **Ring 5 (domain)** — vinculando `CacheBackend` a subsistemas concretos de armazenamento (atualmente `RedisCacheAdapter` sobre [`core.redis`](/pt-br/docs/stdlib/redis)).

O código da aplicação programa contra `C: CacheBackend`, escolhendo um adaptador concreto na inicialização. Adaptadores nunca reimplementam enquadramento de rede nem pooling de conexões; eles delegam diretamente ao subsistema subjacente.

## Início rápido {#quick-start}

### Auxiliares puros de valor e TTL (executáveis sem servidor) {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### Auxiliar genérico cache-aside sobre `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // Computa ou busca do armazenamento primário e armazena em cache por 5 minutos.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Conectando `RedisCacheAdapter` e descendo para `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text grava bytes UTF-8; get_text decodifica tanto TextValue quanto Bytes UTF-8.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Incremento atômico de contador via CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Toma emprestado o RedisClient subjacente para comandos exclusivos do Redis, como SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Escolhendo um padrão de cache {#choosing-a-caching-pattern}

| Necessidade | API | Observações |
|---|---|---|
| Armazenar em cache strings UTF-8 ou payloads JSON | `get_text` / `set_text` com `CacheTtl` | Aceita tanto `TextValue` quanto `Bytes` UTF-8 na leitura |
| Armazenar em cache blobs binários brutos | `get_bytes` / `set_bytes` | Evita a sobrecarga de validação UTF-8 |
| Contadores atômicos de limite de taxa ou acertos | `cache.incr_by(&key, delta)` | Retorna o contador `Int` com sinal atualizado |
| Leitura única com consumo e remoção | `get_and_delete` | Útil para tokens de uso único ou caches de nonce |
| Comandos específicos do backend Redis (`SADD`, streams, pub/sub) | `cache.client()` + `core.redis.commands` | Desça diretamente sem contornar o gerenciamento de conexões |

## Estrutura de módulos {#module-layout}

| Módulo | Ring | Exportações |
| --- | --- | --- |
| `core.cache` | 3 | Reexportações na raiz de `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protocolo, definições de valor/TTL/erro e funções auxiliares assíncronas genéricas. |
| `core.cache.adapters` | 5 | Reexporta `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` implementando `CacheBackend` sobre `core.redis.RedisClient`. |

## Modelo de valor e TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` deriva `Eq`, `Clone` e `Debug`:

| Variante | Payload | Uso típico |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Payload binário bruto ou bytes no nível de rede retornados por armazenamentos orientados a bytes. |
| `TextValue` | `(Text)` | Texto UTF-8 (por exemplo, JSON serializado). |
| `Counter` | `(Int)` | Contador inteiro com sinal pareado com `incr_by` atômico. |
| `StringSet` | `(List<Text>)` | Membros de grupo de etiquetagem ou invalidação. |

`cache_value_kind(v: &CacheValue) -> Text` retorna `"Bytes"`, `"TextValue"`, `"Counter"` ou `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` deriva `Eq` e `Debug` e implementa `Clone`. Payloads inteiros refinados rejeitam durações de expiração não positivas:

| Variante | Payload | Significado |
| --- | --- | --- |
| `Persistent` | *(nenhum)* | Sem expiração; persiste até ser sobrescrito ou despejado. |
| `Seconds` | `(Int { >= 1 })` | Expira após pelo menos 1 segundo. |
| `Millis` | `(Int { >= 1 })` | Expira após pelo menos 1 milissegundo. |

| Auxiliar | Assinatura | Comportamento |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` para `Persistent`; arredonda `Millis(ms)` para cima via `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` para `Persistent`; multiplica `Seconds(s)` por `1000`. |

## Taxonomia de erros {#error-taxonomy}

`CacheError` implementa `Display`, `Debug`, `PartialEq` e `Eq` (igualdade estrutural entre variantes e payloads):

| Variante | Campos / Payload | Significado |
| --- | --- | --- |
| `NotFound` | `(Text)` | Chave ausente ou expirada. |
| `Network` | `(Text)` | Backend inacessível ou falha de transporte. |
| `Encoding` | `(Text)` | O valor não pode ser codificado para o backend ou os bytes em cache não são UTF-8 válido. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | O tipo de valor armazenado não corresponde ao auxiliar tipado solicitado ou ao tipo de chave no Redis. |
| `TooLarge` | `{ size: Int, limit: Int }` *(campos privados)* | O valor excedeu o limite de tamanho do backend. |
| `InvalidKey` | `(Text)` | A chave violou restrições de nomenclatura do backend. |
| `Backend` | `(Text)` | Erro genérico ou não mapeado do backend (falha de autenticação, resposta malformada, laço de redirecionamento). |

## Protocolo `CacheBackend` {#cachebackend-protocol}

Todo backend concreto implementa oito primitivas `async`:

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

| Primitiva | Retorno em sucesso | Semântica |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` quando a chave está ausente ou expirada. |
| `set` | `()` | Armazena ou sobrescreve a entrada com `ttl`. |
| `set_if_absent` | `Bool` | Armazena somente se a chave estiver ausente; `true` se e somente se recém-armazenada. |
| `delete` | `Int` | Número de chaves removidas (`0` ou `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Uma entrada por chave solicitada na ordem de entrada. |
| `incr_by` | `Int` | Soma `delta` atomicamente (inicializando chaves ausentes em `0`); retorna a nova contagem. |
| `expire` | `Bool` | Atualiza o TTL (`Persistent` remove a expiração); `false` se a chave não existir. |
| `ping` | `()` | Ida e volta de verificação de integridade do backend. |

## Funções auxiliares assíncronas tipadas {#typed-async-helper-functions}

`core.cache` exporta cinco funções `async` autônomas genéricas construídas sobre `CacheBackend`:

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Aceita tanto `CacheValue.TextValue` quanto `CacheValue.Bytes` UTF-8 válidos (para que valores armazenados via `RedisCacheAdapter` façam ida e volta diretamente). Retorna `CacheError.Encoding` em UTF-8 inválido e `CacheError.TypeMismatch` em `Counter` ou `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Retorna o payload de `CacheValue.Bytes` ou `CacheError.TypeMismatch` para qualquer outra variante. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Encapsula `value` em `CacheValue.TextValue` e delega para `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Encapsula `value` em `CacheValue.Bytes` e delega para `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Chama `c.get(key).await?` seguido de `c.delete(key).await?` quando presente (duas operações, não um `GETDEL` atômico no servidor). |

## Adaptador Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Item | Assinatura | Descrição |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(campo privado `inner: RedisClient`)* | Implementação de `CacheBackend` que delega para `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Encapsula um `RedisClient` já conectado. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Conecta via `core.redis.connect_url(url).await` e encapsula em `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Toma emprestado o `RedisClient` subjacente para comandos fora de `CacheBackend` (conjuntos, hashes, conjuntos ordenados, streams, pub/sub, scripts Lua). |

### Fidelidade de valores e ressalvas no Redis {#redis-value-fidelity-and-caveats}

- **Codificação de valores:** `set` e `set_if_absent` armazenam `Bytes`, `TextValue` (UTF-8) e `Counter` (texto decimal) como valores de string no Redis. `get` e `mget` sempre retornam `CacheValue.Bytes`; use `get_text` para decodificar strings UTF-8 de forma transparente.
- **Rejeição de `StringSet`:** passar `CacheValue.StringSet` para `RedisCacheAdapter.set` ou `set_if_absent` retorna `CacheError.Encoding`. Use `adapter.client()` com `core.redis.commands.sadd` / `smembers` para conjuntos nativos do Redis.
- **TTL não atômico em `set_if_absent`:** `RedisCacheAdapter.set_if_absent` emite `SET ... NX` seguido de `PEXPIRE` quando `ttl` é finito (dois comandos Redis em vez de um único `SET ... NX PX` atômico). Se a conexão cair entre os comandos, a chave pode persistir sem TTL.
- **Mapeamento de erros:** `RedisError.NotFound`, `Network` e `TypeMismatch { expected, found }` mapeiam 1-para-1; `Auth`, `InvalidReply`, `RedirectLoop` e `Backend` mapeiam para `CacheError.Backend`.

### Aquisição de lease distribuído e buscas em lote {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` e `mget` oferecem suporte simples a aquisição de leases e leituras em lote contra qualquer `CacheBackend`:

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## Semântica de concorrência e memória {#concurrency-and-memory-semantics}

- **Acesso compartilhado:** `RedisCacheAdapter` delega para `RedisClient`, que protege seu pool de conexões TCP ociosas atrás de um `RwLock` e limita requisições concorrentes em voo com um `Semaphore`. Todos os métodos de `CacheBackend` recebem `&self`, permitindo uso concorrente compartilhado entre tarefas assíncronas.
- **Entradas emprestadas:** chaves (`&Text`), valores (`&CacheValue`) e expirações (`&CacheTtl`) são passados por referência verificada por CBGR para que chamadas com falha ou consultas somente leitura evitem transferências de posse desnecessárias.

## Status {#status}

| Arquivo | Status | Observações |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Apenas reexportações na raiz. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — cobertura de `CacheValue`, `CacheTtl`, `CacheError` e `Display`. |
| `adapters/redis.vr` | **undocumented** | Adaptador fino que delega para `core.redis`. |

## Contrato de adaptador para novos backends {#adapter-contract-for-new-backends}

1. Adicione `core/cache/adapters/<name>.vr` e implemente `CacheBackend`.
2. Delegue o protocolo de rede, o pooling e as retentativas ao módulo de armazenamento subjacente em vez de duplicar lógica de transporte dentro do adaptador.
3. Mapeie os erros do armazenamento para `CacheError` sem perder os nomes de campo de `TypeMismatch` nem silenciar falhas.
4. Adicione uma suíte de regressão em `core-tests/cache/<name>/` exercitando todos os oito métodos do protocolo contra um stub do backend.

## Veja também {#see-also}

- [`core.redis`](/pt-br/docs/stdlib/redis) — cliente Redis completo, comandos tipados, streams, transações e scripting Lua.
- [`core.storage`](/pt-br/docs/stdlib/storage) — protocolo abstrato de armazenamento de objetos.
- [`core.search`](/pt-br/docs/stdlib/search) — protocolo abstrato de índice de busca.
- [`core.async`](/pt-br/docs/stdlib/async) — modelo de execução assíncrona usado por `CacheBackend`.

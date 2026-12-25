---
sidebar_position: 7
title: cache
description: "Subsistema abstrato de cache — protocolo CacheBackend, modelos de valor e erro, auxiliares tipados e o adaptador Redis."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/pt-br/docs/stdlib/cache"
---

# `core.cache` — Subsistema abstrato de cache {#core-cache-abstract-cache-subsystem}

`core.cache` fornece uma interface de cache agnóstica em relação ao backend. Consumidores
programam contra o protocolo `CacheBackend` e escolhem um adaptador concreto
(atualmente `RedisCacheAdapter` sobre `core.redis`) no momento da construção.

Isso separa *o quê* você armazena em cache (a superfície do protocolo) de *onde*
ele reside (a implementação do backend), permitindo que o código chamador permaneça independente
de um armazenamento específico.

## Estrutura {#layout}

| Arquivo | Conteúdo |
|---|---|
| `mod.vr` | Reexportações públicas (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, auxiliares tipados) |
| `types.vr` | Protocolo `CacheBackend`, modelos de valor/TTL/erro e funções auxiliares genéricas |
| `adapters/mod.vr` | Módulo agregador de adaptadores |
| `adapters/redis.vr` | `RedisCacheAdapter` sobre `core.redis` |

Disciplina de composição: adaptadores não reimplementam preocupações de nível
de protocolo. Eles delegam ao subsistema multipropósito subjacente
(como `core.redis` para Redis) e expõem apenas a superfície moldada para `CacheBackend`.
Backends adicionais devem ficar sob `core/cache/adapters/<name>.vr`
sem exigir alterações nos chamadores.

## Modelo de valor {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // carga útil bruta de bytes
    | TextValue(Text)                // string UTF-8 (tipicamente JSON)
    | Counter(Int)                   // contador monotônico — INCR/DECR atômico
    | StringSet(List<Text>);         // conjunto de strings (grupos de marcação / invalidação)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // sem expiração
    | Seconds(Int { >= 1 })          // expira após N segundos
    | Millis(Int { >= 1 });          // precisão de subsegundos

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` também exporta três auxiliares de inspeção de valor/TTL:

- `cache_value_kind(&CacheValue) -> Text` — retorna `"Bytes"`, `"TextValue"`,
  `"Counter"` ou `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — retorna `Maybe.None` para
  `Persistent`, arredonda `Millis` para cima para segundos inteiros via `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — retorna `Maybe.None` para
  `Persistent` ou a duração em milissegundos caso contrário.

Nota de fidelidade de backend: em `RedisCacheAdapter`, `set` codifica `Bytes`,
`TextValue` (UTF-8) e `Counter` (texto decimal) em valores de string do Redis, e
`get` / `mget` retornam valores armazenados como `CacheValue.Bytes`. Passar
`CacheValue.StringSet` para `RedisCacheAdapter.set` ou `set_if_absent` retorna
`CacheError.Encoding`; use `core.redis.commands.sadd` diretamente para conjuntos do Redis.

## Modelo de erro {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // chave ausente ou expirada
    | Network(Text)                                          // acessibilidade do backend
    | Encoding(Text)                                         // serialização / desserialização
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // valor excedeu o limite do backend
    | InvalidKey(Text)                                       // chave viola restrições do backend
    | Backend(Text);                                         // falha genérica específica do backend
```

Um backend relata os tipos solicitado e armazenado nos campos públicos `expected` e
`found` de `CacheError.TypeMismatch`. `RedisCacheAdapter` converte
`RedisError.TypeMismatch` preservando ambos os campos, mapeia `NotFound` e
`Network` diretamente e encapsula falhas `Auth`, `InvalidReply`, `RedirectLoop` e
`Backend` em `CacheError.Backend`.

`Display` e `Debug` formatam cada variante para registro de logs.

## Protocolo CacheBackend {#cachebackend-protocol}

Todo backend concreto implementa estas oito primitivas `async`:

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

| Primitiva | Finalidade |
|---|---|
| `get(&self, key)` | Busca valor pela chave; `Maybe.None` se ausente ou expirada |
| `set(&self, key, value, ttl)` | Armazena valor com TTL; substitui a entrada existente |
| `set_if_absent(&self, key, value, ttl)` | Armazena apenas se a chave estiver ausente; retorna `true` quando armazenado |
| `delete(&self, key)` | Remove chave; retorna o número de chaves removidas (`0` ou `1`) |
| `mget(&self, keys)` | Busca múltiplas chaves; retorna uma entrada por chave na ordem da requisição |
| `incr_by(&self, key, delta)` | Incremento atômico de contador; cria em `0` se ausente |
| `expire(&self, key, ttl)` | Atualiza TTL (`Persistent` remove expiração); `false` se a chave estiver ausente |
| `ping(&self)` | Verificação de integridade de ida e volta |

Operações de nível mais alto são fornecidas como funções `async` genéricas autônomas em
`core.cache` (em vez de métodos padrão de protocolo):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (executa `get` seguido de `delete` quando presente)

Construa `RedisCacheAdapter` (`core.cache.adapters.redis`) com
`from_client(client: RedisClient)` ou
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>`.
Note que `RedisCacheAdapter.set_if_absent` chama `set_nx` seguido de `pexpire`
quando um TTL finito é solicitado (dois comandos Redis em vez de um único
`SET ... NX PX`).

## Status {#status}

| Arquivo | Status | Observações |
|---|---|---|
| `mod.vr` | **não documentado** | Somente reexportações |
| `types.vr` | **somente regressão** | Protocolo, modelo de valor/erro e auxiliares — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **não documentado** | Delega para `core.redis` |

## Contrato de adaptador para novos backends {#adapter-contract-for-new-backends}

Para adicionar um backend `XYZ`:

1. Adicione `core/cache/adapters/xyz.vr`.
2. Implemente `CacheBackend` para `XyzAdapter`.
3. Delegue para `core.xyz` (o subsistema multipropósito) as preocupações de
   nível de protocolo — pool de conexões, novas tentativas, ocultação de dados sensíveis.
4. Exponha apenas os métodos moldados para `CacheBackend`.
5. Adicione um teste de regressão em `core-tests/cache/xyz/` que exercite
   o conjunto completo de primitivas contra um stub de backend.

O protocolo `CacheBackend` é a fronteira: os chamadores permanecem desacoplados do
adaptador escolhido, e cada adaptador mantém o foco em traduzir chamadas
`CacheBackend` para o seu cliente subjacente.

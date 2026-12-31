---
sidebar_position: 39
title: core.net.proxy — Conjunto de ferramentas de proxy reverso L7
description: Pools de conexões upstream, verificações ativas de integridade, balanceadores de carga (round-robin, aleatório, menor número de conexões ponderado), disjuntores no estilo Hystrix, camadas de retentativa com orçamentos e limitadores de taxa por balde de fichas, balde furado e janela deslizante.
status: partial
status_detail: "Os testes de conformidade no interpretador passam em 6 das 7 suítes em core-tests/net/proxy (guarda-chuva, upstream_pool, loadbalancer, circuit_breaker, health_check e retry); rate_limit passa em sua suíte de regressão enquanto sua suíte de testes unitários permanece bloqueada em uma restrição genérica Hash em KeyedRateLimiter.from_fn. Fixtures de relógio ao vivo/transporte upstream e paridade AOT nativa são rastreadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/pt-br/docs/stdlib/proxy"
---

# `core.net.proxy` — Conjunto de ferramentas de proxy reverso L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` é a metade de resiliência componível da pilha de proxy reverso do Verum (**Anel 5 — domain** em `core/rings.toml`). Enquanto [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) fornece o framework de servidor HTTP (roteamento, pipeline de middleware, tipos de requisição/resposta, gerenciamento de conexões), `core.net.proxy` fornece os blocos de construção de resiliência exigidos por gateways de API e planos de dados de malha de serviços: pools upstream, verificações ativas de integridade, balanceadores de carga, disjuntores, camadas de retentativa com orçamentos e limitadores de taxa autônomos.

Cada primitiva pode ser usada isoladamente — por exemplo, envolvendo um cliente de backend com `CircuitBreakerLayer` ou impondo cotas por chamador com `TokenBucket` — e os tipos de camada compõem-se diretamente dentro de uma pilha de middleware Weft via `core.net.weft.service.{Layer, ServiceBuilder}`.

## Escolhendo uma primitiva de proxy {#choosing-a-proxy-primitive}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Reutilização de fluxos TCP ociosos por origem com concessões limitadas e despejo por TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Sondas periódicas em segundo plano e estado de integridade atômico compartilhado | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Distribuir requisições entre upstreams saudáveis (round-robin, aleatório, menor número de conexões ponderado) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Isolar backends com falha usando um disjuntor de três estados (aberto/semiaberto/fechado) | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Retentar falhas transitórias sob um orçamento compartilhado e uma política de idempotência | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Impor cotas de admissão por requisição ou por chave (balde de fichas, balde furado, janela deslizante) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Roteamento completo de servidor HTTP, extratores e pipelines de middleware | [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Início rápido {#quick-start}

Defina um backend upstream e admita uma requisição por meio de um limitador de taxa por balde de fichas:

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## Organização dos módulos {#module-layout}

| Submódulo | Caminho de montagem | Tipos principais e papel |
| --- | --- | --- |
| Pool upstream | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — reutilização TCP ociosa por origem |
| Verificações de integridade | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Balanceador de carga | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Disjuntor | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — disjuntor de falhas de três estados |
| Retentativa | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Limitação de taxa | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Pool de conexões upstream (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` identifica uma origem por `(scheme, host, port)` juntamente com um `name` legível por humanos opcional e um `weight` de escalonamento (padrão `1`). `PartialEq` compara `(scheme, host, port)`, de modo que alterar `name` ou `weight` não altera a chave do pool.

`UpstreamPool.acquire(&upstream)` retira um fluxo TCP ocioso novo para essa origem ou disca um novo `TcpStream` assincronamente com o mutex do pool liberado. O `ConnectionLease` afim retornado detém a posse exclusiva do fluxo até ser descartado ou explicitamente fechado.

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // Descartar `lease` devolve o fluxo ao pool.
    // Após um erro de protocolo, descarte em vez de devolver:
    lease.close();
    Result.Ok(())
}
```

### Semântica de retenção do pool {#pool-retention-semantics}

- `UpstreamPool.default()` mantém até 100 fluxos ociosos no total, 10 por origem, e expira fluxos ociosos após 90 segundos (com tempo de vida máximo ilimitado quando `max_lifetime_ms <= 0`).
- Capacidade zero (`max_idle <= 0`, `max_per_host <= 0` ou `idle_timeout_ms <= 0`) desabilita a retenção.
- Quando uma origem atinge seu teto por host, devolver uma conexão despeja o fluxo ocioso mais antigo para aquela origem. Quando o teto global está cheio para uma origem abaixo de seu teto por host, o fluxo entrante é fechado ao ser descartado.
- `acquire` descarta entradas cuja idade ociosa atingiu `idle_timeout_ms` ou cuja idade desde a abertura atingiu `max_lifetime_ms` (ambas medidas em `Instant` monotônico).
- `idle_count(&origin)` informa os fluxos ociosos armazenados no momento para aquela origem. Aplique TLS separadamente quando uma origem exigir transporte criptografado.

## Verificações de integridade (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` emparelha um `Upstream` e um `ProxyHealthStatus` compartilhado (clonado via `status.clone_handle()` para que os balanceadores de carga observem os mesmos atômicos) com uma política `HealthCheck` (`Disabled`, `Active { ... }` ou `Passive { ... }`).

Os chamadores fornecem um transporte que implementa `HealthProbe`:

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- Retorne `Result.Ok(true)` para uma resposta saudável 2xx, `Result.Ok(false)` para um status HTTP não saudável e `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) para falhas em nível de transporte.
- `ActiveHealthChecker.tick(&probe)` incrementa `probes_attempted()`, executa uma sonda, registra o resultado via `record_outcome` e retorna erros de transporte ao chamador.
- `ActiveHealthChecker.run(&probe)` executa em laço a cada `period_ms`, tratando erros de transporte como sondas com falha para que falhas transitórias de rede não interrompam o laço. `stop()` solicita encerramento gracioso. Políticas `Disabled` e `Passive` retornam imediatamente de `run`.
- `HealthCheck.active(period_ms, path)` usa um timeout de `1000` ms, marca o upstream como não saudável após `3` falhas consecutivas e o restaura após `2` sucessos consecutivos.

## Balanceamento de carga (`loadbalancer`) {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Política | Regra de seleção | Quando usar |
| --- | --- | --- |
| `RoundRobin` | Cursor atômico módulo tamanho do pool, procurando a primeira entrada saudável | Carga uniforme entre upstreams homogêneos |
| `Random` | Deslocamento determinístico a partir do `req_salt` fornecido pelo chamador, procurando entradas saudáveis | Carga assimétrica sem contenção em cursor compartilhado |
| `WeightedLeastConn` | Minimiza `(in_flight * 1000) / max(weight, 1)` entre entradas saudáveis | Frotas de capacidade mista ou latência variável de requisição |

`LbPool.pick(req_salt)` retorna `Maybe<Int>` indexando `entries`, ou `Maybe.None` quando o pool está vazio ou não tem entradas saudáveis. `LbPool.entry(index)` toma emprestado `&UpstreamEntry` (retornando `Maybe.None` para índices fora do intervalo). Chame `entry.mark_acquire()` ao despachar uma requisição e `entry.mark_release()` quando ela concluir.

:::note{title="Nota sobre especialização nativa"}
Sob o interpretador, marcar entradas atualiza seleções ponderadas subsequentes conforme esperado. A especialização AOT nativa no macOS dos contadores atômicos compartilhados dentro de `LbPool.new` atualmente apresenta uma limitação de geração de código.
:::

## Disjuntor (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (armazenado; HalfOpen atualmente fecha após 1 sonda bem-sucedida)
);
```

### Classificação de falhas {#failure-classification}

`CircuitBreakerHandler` trata uma invocação como falha se e somente se:

- O manipulador interno retornou `Result.Err(e)` onde `e.category().is_retryable()` é `true` (`Transient` ou `Upstream`), ou
- O status da resposta é `502`, `503` ou `504`.

Respostas `4xx` de cliente **não** são contabilizadas como falhas do disjuntor, evitando que requisições de cliente malformadas desarmem o disjuntor para outros chamadores. Quando aberto, as requisições falham rapidamente com `WeftError.Overloaded` sem tocar no manipulador interno.

## Camada de retentativa com orçamentos (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // teto de retentativas por janela de reabastecimento
// RetryLayer.new recebe apenas max_attempts; backoff e orçamento são passos do construtor.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Backoff exponencial**: a tentativa *i* (começando em `1` para a primeira retentativa) aguarda `2^i * backoff_base_ms`, limitado a `backoff_max_ms` (padrões: base de `50` ms, máximo de `5_000` ms).
- **Orçamento de retentativas**: `RetryBudget` usa um contador atômico compartilhado (`try_consume` / `refill`) para que uma interrupção em toda a frota não dispare uma tempestade de retentativas. Agende uma tarefa periódica de temporizador para chamar `budget.refill()`. Se o orçamento estiver vazio antes de uma espera de retentativa, a camada retorna o último erro de upstream imediatamente (`WeftError.UpstreamIo("upstream 503")` para um HTTP 503, ou `WeftError.Overloaded` se nenhum foi registrado).
- **Idempotência**: por padrão (`NonIdempotentPolicy.Disabled`), apenas métodos HTTP idempotentes (`Method.is_idempotent()`) realizam retentativa; métodos não idempotentes como `POST` são encaminhados uma única vez. Habilite retentativas com chave de idempotência com `.with_idempotency_key_retry()` (verifica `idempotency-key`) ou `.with_idempotency_header(name)`.

## Limitação de taxa (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` fornece três algoritmos de limitação de taxa de proprietário único (`&mut self`) usando aritmética inteira de microssegundos:

| Limitador | Construtor | Semântica | Caso de uso |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Reabastece a `rate_per_s` até `capacity`; rajadas até `capacity` | Limites justos com rajadas limitadas (chaves de API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Drena o volume enfileirado a `rate_per_s` fixo | Modelagem de saída e suavização de tráfego externo |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Estimativa ponderada de dois baldes em espaço e tempo O(1) | Cotas estritas por janela sem picos de rajada |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="Propriedade e concorrência"}
`TokenBucket`, `LeakyBucket` e `SlidingWindow` são tipos `&mut self` de proprietário único sem atômicos nem travas internas. Ao compartilhar um limitador entre tarefas concorrentes, envolva-o em `Shared<Mutex<TokenBucket>>`, ou use `core.net.weft.backpressure.RateLimitLayer` para uma camada de middleware de balde de fichas atômico sem travas.
:::

### Limitadores por chave (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` cria preguiçosamente um limitador independente por chave (como IP do cliente, locatário ou token de API) na primeira admissão e limita a cardinalidade de chaves em tempo O(1) via [`core.collections.lru.LruCache<K, L>`](/pt-br/docs/stdlib/collections#caches):

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Constrói um limitador por chave com capacidade `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Constrói um limitador por chave com um limite LRU explícito (`max_keys < 1` limita a `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Constrói um limitador por chave a partir de uma função construtora simples sem encaixotar `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(exige `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Atualiza a recência e delega ao limitador existente via `LruCache.get_mut`; constrói preguiçosamente um novo limitador para chaves inéditas, despejando a chave usada menos recentemente ao atingir `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Retorna o número de chaves ativas retidas no momento |
| `max_keys` | `fn(&self) -> Int` | Retorna a capacidade LRU de chaves configurada |
| `evictions` | `fn(&self) -> UInt64` | Retorna a contagem cumulativa de chaves despejadas por pressão de capacidade LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Verifica pertinência sem alterar a recência |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Remove `key` imediatamente; retorna `true` se ela existia |
| `clear` | `fn(&mut self)` | Descarta todas as chaves rastreadas e reinicia a ordem LRU preservando `evictions()` |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

Assim como os limitadores autônomos, `KeyedRateLimiter` é um tipo `&mut self` de proprietário único; envolva-o em `Shared<Mutex<KeyedRateLimiter<K, L>>>` ao compartilhar entre tarefas concorrentes.

## Composição em um pipeline Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` aceita cada camada **por referência** (`&L`) e envolve os manipuladores de dentro para fora:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

Fronteiras arquiteturais principais ao compor camadas:

- **Camada de limitação de taxa vs protocolo**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) é a `Layer` atômica do Weft. `core.net.proxy.rate_limit.RateLimiter` é o protocolo `&mut self` autônomo implementado por `TokenBucket`, `LeakyBucket` e `SlidingWindow`.
- **`ServiceBuilder.layer` toma emprestado `&L`**: vincule cada camada antes de passar `&layer` para `.layer(&layer)`.
- **`UpstreamPool` não é uma camada**: mantenha `UpstreamPool` dentro da sua implementação mais interna de `Handler`; as camadas de middleware envolvem o manipulador em vez de envolver o pool.

## Perfil de concorrência e custo {#concurrency-cost-profile}

| Componente | Modelo de sincronização | Custo no caminho quente |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Proprietário único `&mut self` (sem atômicos) | Aritmética inteira + `Instant` fornecido pelo chamador |
| `KeyedRateLimiter.try_admit` | Proprietário único `&mut self` (envolva em `Shared<Mutex<...>>` para compartilhar) | Toque médio O(1) em `LruCache.get_mut` + despejo LRU O(1) no estouro de capacidade |
| `RateLimitLayer` (`weft.backpressure`) | Laço CAS atômico sem travas (`AcqRel` / `Acquire`) | Reabastecimento atômico de subfichas + retirada por CAS |
| `CircuitBreakerLayer` | Atômicos compartilhados (`Acquire` / `Release` / `AcqRel`) | Leitura de `SystemTime.now()` + carga atômica de estado quando `Closed` |
| `RetryBudget.try_consume` | `AtomicInt` compartilhado (`AcqRel` fetch-sub, restaura em underflow) | Um RMW atômico por tentativa de retentativa |
| `UpstreamPool.acquire` (acerto) | `Mutex<IdlePool>` + pop de pilha | Aquisição/liberação de trava + verificação de idade monotônica |
| `UpstreamPool.acquire` (erro) | Discagem executa fora do mutex | Limitado pelo TCP connect do SO |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` por entrada (`Acquire`) | Varredura linear O(upstreams) |

## Limitações conhecidas {#deferred}

| Recurso | Estado atual |
| --- | --- |
| Hashing consistente / Maglev e power-of-two-choices | Não implementado |
| Multiplexação HTTP/2 por conexão upstream | Não implementado — `UpstreamPool` concede um fluxo TCP por vez |
| Upgrade TLS dentro de `UpstreamPool` | Apenas TCP simples; envolva fluxos concedidos com `core.net.tls.TlsStream` |
| Transferência com cópia zero KTLS / `io_uring` splice | Não implementado |
| Verificações passivas de integridade baseadas em observador | Configuração de dados existe (`HealthCheck.Passive`); a conexão com observador de tráfego ao vivo está incompleta |

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.net.proxy` (guarda-chuva) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (suíte de regressão passa; testes unitários de `KeyedRateLimiter.from_fn` permanecem bloqueados na inferência genérica de `Hash`) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Veja também {#see-also}

- [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview) — servidor HTTP tipado e framework de middleware.
- [`core.net.weft.backpressure`](/pt-br/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, `RateLimitLayer` atômico, `LoadShedLayer`, `CoDelLayer` e `WfqLayer`.
- [`core.net`](/pt-br/docs/stdlib/net) — camadas base TCP, UDP, DNS, TLS 1.3 e HTTP.
- [`core.metrics`](/pt-br/docs/stdlib/metrics) — contadores, medidores e histogramas para telemetria de proxy.

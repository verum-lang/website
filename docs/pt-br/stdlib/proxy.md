---
title: core.net.proxy — Conjunto de ferramentas de proxy reverso L7
description: Pools de conexões upstream, verificações ativas de integridade, balanceadores de carga (round-robin, aleatório, menor número de conexões ponderado), disjuntores no estilo Hystrix, camadas de retentativa com orçamentos e limitadores de taxa por balde de fichas, balde furado e janela deslizante. Os blocos de construção para gateways de API e planos de dados de malha de serviços.
status: partial
locale: "pt-br"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/pt-br/docs/stdlib/proxy"
---

# `core.net.proxy` — Conjunto de ferramentas de proxy reverso {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` é a metade de *middleware componível* da pilha de proxy
reverso do Verum. Enquanto `core.net.weft` fornece o framework completo do
lado do servidor (roteamento, pipeline de middleware, tipos de requisição/resposta,
gerenciamento de arenas), `core.net.proxy` fornece as primitivas individuais de
resiliência presentes em todo proxy de produção: pools upstream, verificações
de integridade, balanceadores de carga, disjuntores, camadas de retentativa e
limitadores de taxa.

Cada módulo pode ser usado de forma independente — o disjuntor pode envolver
um driver de banco de dados, o limitador de taxa pode usar o usuário autenticado
como chave — mas todos se compõem de forma limpa dentro de um pipeline de
middleware Weft por meio dos protocolos compartilhados `Layer` / `Handler`.

## Motivação de design {#design-rationale}

A divisão em seis blocos de construção (limitação de taxa, retentativa, timeout,
pool upstream, verificação de integridade, disjuntor) é o formato convergente
ao qual todo proxy L7 de produção chega — Envoy, HAProxy e Pingora expõem o
mesmo conjunto sob nomes diferentes. Compartilhar esse vocabulário (estados,
limiares, orçamentos) torna os componentes de proxy do Verum compatíveis
diretamente no nível operacional: operadores que leem um runbook do Envoy
conseguem operar a pilha Verum sem reaprender conceitos.

## Organização do módulo {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — reuso de TCP por origem |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — resultados de sonda e transições de integridade |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — máquina de estados finitos de três estados no estilo Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — backoff exponencial com orçamento global |
| `core.net.proxy.rate_limit` | Protocolo `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + pool {#upstream-pool}

`Upstream` identifica uma origem por esquema, host e porta. Seu rótulo e peso podem variar sem alterar sua chave no pool de conexões. `UpstreamPool.acquire` abre um fluxo TCP ou retira um fluxo ocioso recente para aquela origem. O `ConnectionLease` retornado detém a posse exclusiva do fluxo até a liberação.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Liberação de um fluxo {#releasing-a-stream}

Descartar a concessão torna seu fluxo disponível para reuso. Após um erro de aplicação ou de protocolo, chame `lease.close()` para descartar o fluxo. `lease.stream_mut()` toma emprestado o fluxo TCP enquanto a concessão está ativa. Aplique TLS separadamente quando uma origem exigir uma conexão criptografada.

O pool padrão mantém até 100 fluxos ociosos entre todas as origens e 10 por origem. Uma capacidade zero desabilita a retenção. Quando uma origem está cheia, o pool substitui seu fluxo ocioso mais antigo. Quando o limite total está cheio, uma liberação para uma origem abaixo de seu limite fecha o fluxo que entra. `idle_count(&origin)` relata as entradas armazenadas. A retirada descarta entradas cuja idade ociosa atingiu `idle_timeout_ms` ou cuja idade desde a abertura atingiu o tempo máximo de vida configurado. Ambas as idades usam tempo monotônico. O tempo limite de ociosidade padrão é de 90 segundos, e um tempo máximo de vida igual a zero permite idade ilimitada.

## Verificações de integridade {#health-checks}

`ActiveHealthChecker` associa um `Upstream` e um `ProxyHealthStatus`
compartilhado a uma política `HealthCheck`. Um transporte implementa
o método assíncrono `HealthProbe.probe(&self, upstream, path, timeout_ms)`
e retorna `Result<Bool, HealthCheckError>`. Uma sonda bem-sucedida retorna
`Ok(true)`, uma resposta malsucedida retorna `Ok(false)` e uma falha de
transporte retorna `Err`.

`tick` contabiliza uma tentativa e registra uma resposta. Ele retorna erros de
transporte ao chamador. O laço periódico `run` registra cada erro desse tipo
como uma sonda com falha e continua após o intervalo configurado.
`HealthCheck.active(period_ms, path)` usa um timeout de 1.000 ms, marca o
upstream como não íntegro após três falhas consecutivas e o restaura após dois
sucessos consecutivos. `stop()` solicita o encerramento do laço. Políticas
desabilitadas e passivas retornam imediatamente de `run`.

## Balanceadores de carga {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Política | Quando usar |
|----------|-------------|
| `RoundRobin` | Carga uniforme, upstreams homogêneos — a opção mais simples |
| `Random` | Carga assimétrica; evita custo de coordenação e efeito manada em um contador "próximo" |
| `WeightedLeastConn` | Capacidade mista; escolhe `argmin(in_flight / weight)` — padrão do Envoy / HAProxy |

`LbPool.pick(request_salt)` retorna o índice da entrada selecionada como `Maybe<Int>`.
Um pool vazio ou um pool sem entradas íntegras retorna `Maybe.None`.
`entry(index)` toma emprestada a entrada correspondente e retorna `Maybe.None` para
um índice negativo ou fora dos limites. Chame `mark_acquire()` ao atribuir a
requisição e `mark_release()` quando ela terminar. O balanceador de menor número de
conexões ponderado trata pesos menores que um como um. No interpretador, marcar uma
entrada atualiza a próxima seleção. Compilar esse pool para macOS nativo pode falhar
ao especializar os contadores atômicos compartilhados em seu construtor.

## Disjuntor (três estados no formato RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: qualquer falha
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Classificação de falhas {#failure-classification}

O disjuntor contabiliza uma invocação como uma *falha* se, e somente se, **qualquer uma** das condições ocorrer:

- O tratador interno retornou `Err(_)` E o `ErrorCategory` do erro
  é `Transient` ou `Upstream` (conforme a matriz de elegibilidade a retentativa da especificação de rede §5.6).
- O status da resposta é `502 / 503 / 504`.

Respostas 4xx **não** são falhas — uma requisição de cliente malformada não
deve desarmar o disjuntor para todos os outros clientes. Essa é a percepção
central da especificação que evita a classe de bugs de "retentativa cega em
400 Bad Request".

## Camada de retentativa com orçamentos {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* teto de retentativas/seg */ 100);
// `new` recebe APENAS o limite de tentativas; backoff e orçamento são
// etapas do builder, não argumentos do construtor.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Backoff exponencial: a *i*-ésima retentativa aguarda `2^i × backoff_base_ms`,
limitada a `backoff_max_ms`. O `RetryBudget` opcional é um balde de fichas
compartilhado que evita *tempestades de retentativas* — quando todo upstream
está degradado, tentar novamente apenas amplifica a indisponibilidade. Uma
configuração típica é 10% do RPS ativo como folga; o orçamento executa `refill`
periodicamente por meio de uma tarefa temporizada.

### Elegibilidade a retentativa {#retryability}

Por padrão, a camada encaminha uma requisição não idempotente como POST uma vez e
retorna sua resposta upstream, incluindo status e corpo.
Para uma requisição idempotente como GET, HTTP 502, 503 e 504 e erros nas
categorias `Transient` ou `Upstream` são elegíveis para outra tentativa.
A camada verifica o orçamento compartilhado antes de aguardar o backoff. Se o
orçamento estiver vazio, ela retorna o último erro upstream. Para um HTTP 503,
esse erro é `WeftError.UpstreamIo("upstream 503")`. Uma retentativa bem-sucedida
retorna a nova resposta upstream.

## Limitação de taxa {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after para respostas 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Três algoritmos clássicos, todos implementando `RateLimiter`:

| Limitador | Semântica | Caso de uso |
|-----------|-----------|-------------|
| `TokenBucket` | Capacidade *C*, taxa de reabastecimento *R* — permite rajadas até *C*, taxa de longo prazo *R* | Limites justos com rajadas toleradas (chaves de API) |
| `LeakyBucket` | Drenagem em taxa fixa por fila de capacidade *C* — suaviza a saída para exatamente *R* req/s | Modelagem de saída, adequação à taxa de saída |
| `SlidingWindow` | *N* eventos nos últimos *W* segundos com rolagem suavizada | Cotas estritas de "*N* por minuto", sem rajadas |

Um parâmetro `cost` permite que chamadores cobrem operações não uniformes: por exemplo,
`try_admit(cost = 10)` para um endpoint pesado faz com que uma requisição consuma
dez fichas do mesmo balde.

### Limitadores por chave {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Distribua um limitador por chave — por IP, por usuário autenticado,
por token de API. O espaço de chaves é limitado pela capacidade no mapa mais
uma política de despejo LRU para que um chamador malicioso não possa esgotar
a memória com chaves inéditas.

## Composição em um pipeline Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` é um PROTOCOLO (`core/net/weft/service.vr`) e não possui
    // `builder`; o tipo que compõe camadas é `ServiceBuilder`, e ele
    // envolve o serviço MAIS INTERNO — aqui o handler, que DETÉM o pool —
    // e então chama `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Cada `Layer` implementa o mesmo protocolo (envolver um `Handler`, produzir
um novo `Handler`), portanto a ordem de empilhamento acima é lida de *dentro para fora*:
primeiro limitação de taxa, depois disjuntor, depois retentativa e, por fim, o
handler que acessa o pool upstream.

As APIs de camada usam estas declarações:

* a camada de limitação de taxa é **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), construída com
  `new(rate_per_sec, burst)`. `RateLimiter` é o PROTOCOLO que
  `TokenBucket` e afins implementam, e ele não tem construtor
  `token_bucket`;
* `RetryLayer.new` recebe **um único** argumento, `max_attempts`. Backoff e
  orçamento são métodos do builder — `.with_backoff(base_ms, max_ms)` e
  `.with_budget(..)` — não parâmetros posicionais, e o invólucro é
  `Maybe.Some`, nunca `Some` sem qualificação;
* **`UpstreamPool` não é uma camada.** Ele não possui `as_layer`, e colocá-lo
  na pilha descreve erroneamente a arquitetura: o pool é um recurso que o
  handler mais interno detém, não um envoltório em torno de um handler. Uma
  camada envolve um `Handler`; o pool é onde o handler envolvido finalmente
  envia bytes.

## Notas de desempenho {#performance-notes}

| Operação | Custo |
|----------|-------|
| `TokenBucket.try_admit` | 1 × fetch-sub atômico + leitura de relógio — ~15 ns |
| Passagem em `CircuitBreaker` (estado `Closed`) | 1 × carga atômica — ~5 ns |
| `UpstreamPool.acquire` (acerto) | 1 × Mutex + remoção FIFO — ~80 ns |
| `UpstreamPool.acquire` (falta, abre novo TCP) | limitado pelo SO — 0,1 ms a 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 carga atômica / entrada |

Todos os atômicos usam `MemoryOrdering.AcqRel` no caminho de consumo e
`Release` no caminho de reabastecimento — o suficiente para evitar reordenação
sem penalizar o caminho quente com `SeqCst`.

## Limitações {#deferred}

| Recurso | Status |
|---------|--------|
| Hashing consistente / Maglev | Não implementado |
| Power-of-two-choices | Não implementado |
| Multiplexação HTTP/2 por conexão upstream | Não implementado — uma requisição por conexão TCP |
| Repasse por KTLS / `io_uring send-zc` | Não implementado |
| Integridade passiva baseada em observador | Hook interno conectado; superfície pública instável |

## Veja também {#see-also}

- [`stdlib/net/weft`](/pt-br/docs/stdlib/net/weft/overview) — o framework mais amplo
  de proxy reverso no qual essas primitivas se inserem.
- [`stdlib/net`](/pt-br/docs/stdlib/net) — camadas base de TCP, TLS e HTTP.
- [`stdlib/metrics`](/pt-br/docs/stdlib/metrics) — cada camada aqui expõe
  contadores / histogramas no formato Prometheus para visibilidade.

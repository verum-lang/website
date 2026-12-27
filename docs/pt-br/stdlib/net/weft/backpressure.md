---
sidebar_position: 10
title: Contrapressão e descarte de carga
description: ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admissão por tempo de permanência) e WfqLayer justo por locatário.
status: unverified
status_detail: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, CoDelLayer, WfqLayer e AdaptiveConcurrencyLayer estão implementados em core.net.weft.{backpressure, adaptive}; não existe nenhuma linha de conformidade dedicada por submódulo em INVENTORY.md."
locale: "pt-br"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ee57b7fb2ebf74f8"
slug: "/pt-br/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

O Weft impõe contrapressão explícita e tipada em três eixos:

| Eixo | Camada | Mecanismo |
| --- | --- | --- |
| 1. Middleware de admissão | `core.net.weft.{backpressure, adaptive}` | `WeftError.Overloaded` (HTTP 503) com falha rápida via semáforo, balde de tokens CAS, limite Vegas, porta de permanência CoDel ou WFQ por locatário |
| 2. Prontidão de serviço e filas limitadas | `core.net.weft.service`, `core.async` | `Service.poll_ready` / `Permit` afim e canais limitados |
| 3. Controle de fluxo de transporte | `core.net.{tcp, http2, quic}` | Janelas de recepção TCP, `WINDOW_UPDATE` HTTP/2, créditos de stream/conexão QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` e `AdaptiveConcurrencyLayer` implementam `Layer<H>` para `H: Handler` onde `H.Error: From<WeftError>`, rejeitando tráfego excedente com `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` implementa `Layer<H>` para qualquer `H: Handler` (sem restrição `From<WeftError>`) e carimba um cabeçalho `retry-after` em respostas `Result.Ok` `503` sem emitir `WeftError.Overloaded` por conta própria. Cada camada encapsula `H` em seu tipo de manipulador público correspondente (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Início rápido {#quick-start}

Exercite os controles de admissão de `RateLimitLayer`, `LoadShedLayer` e `AdaptiveConcurrencyLayer` (Vegas) diretamente em memória:

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

Impõe um limite rígido de chamadas `handle` simultâneas em andamento usando um `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // campo privado

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` chama `permits.try_acquire_guard()` não bloqueante. Quando as permissões estão esgotadas, ele falha rapidamente com `WeftError.Overloaded` em vez de enfileirar indefinidamente. O guarda do semáforo é liberado automaticamente quando o manipulador interno conclui.

## `RateLimitLayer` {#ratelimitlayer}

Limitador de taxa atômico sem bloqueios por balde de tokens compartilhado entre requisições concorrentes:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // campo privado (`TokenBucket` é interno)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Armazena reservas em subtokens (`tokens * 1000`) e reabastece via laços CAS usando `MemoryOrdering.AcqRel` / `Acquire` para que retiradas concorrentes nunca sejam perdidas durante o reabastecimento.
- Quando `try_consume()` retorna `false`, `RateLimitHandler` falha rapidamente com `WeftError.Overloaded`.
- Prefira `RateLimitLayer` a `core.net.proxy.rate_limit.TokenBucket` (que é de proprietário único `&mut self`) sempre que um limitador for compartilhado entre tarefas de manipuladores.

## `LoadShedLayer` {#loadshedlayer}

Carimba um cabeçalho de resposta `retry-after` (em segundos) em respostas HTTP `503` `Result.Ok` emitidas por manipuladores a jusante (valores `Result.Err` passam inalterados):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // construtor inerente (1 segundo)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Limite de concorrência autoajustável em `core.net.weft.adaptive` baseado no algoritmo de congestionamento TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* opaco */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Rastreia o RTT mínimo observado em relação ao RTT atual: quando a latência sobe (indicando enfileiramento a jusante), estreita o limite de concorrência em direção a `min_limit`; quando a latência permanece próxima do mínimo, amplia em direção a `max_limit`.

## `CoDelLayer` — admissão por tempo de permanência (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Controle de admissão por Atraso Controlado (Controlled Delay) na camada de aplicação:

```verum
// Todos os campos são privados (`CoDelState` é interno).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // alvo 5 ms, intervalo 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` lê `x-weft-submitted-at` (carimbado por `core.net.weft.connection.serve_http1` e `core.net.weft.http3`) para calcular o tempo de permanência em milissegundos.
- Rastreia o tempo mínimo de permanência observado em cada janela deslizante `interval_ms`. Quando o mínimo da janela excede `target_ms`, o CoDel entra em modo de descarte e rejeita requisições com `WeftError.Overloaded` no intervalo de controle sublinear `interval_ms / sqrt(drop_count)` até que o mínimo da janela retorne para `target_ms` ou abaixo.

## `WfqLayer` — deficit round-robin justo por locatário {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` fornece admissão por deficit round-robin em O(1) entre locatários:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // quantum padrão 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` recebe `Text` com posse e adiciona ou atualiza o peso positivo de um locatário preservando seu saldo de déficit acumulado.
- `admit(&tenant, cost_us)` toma `&Text` emprestado, credita `quantum_us * weight` e admite a requisição se o saldo cobrir o `cost_us` positivo, deduzindo `cost_us` em uma única atualização CAS atômica. Custos não positivos são rejeitados.
- `WfqHandler` lê `x-weft-tenant` (com padrão `_default`; locatários não registrados com custo positivo passam quando nenhum slot `_default` está registrado) e `x-weft-cost-us` (com padrão `quantum_us`), retornando `WeftError.Overloaded` em caso de recusa.

## Exemplo de composição {#composition-example}

Passe cada camada **por referência** (`&layer`) para `ServiceBuilder.layer`. Observe que `LoadShedLayer` carimba `retry-after` apenas em respostas `Result.Ok` `503`; `Result.Err(WeftError.Overloaded)` retornado por `WfqLayer`, `CoDelLayer` ou `AdaptiveConcurrencyLayer` passa pelo `LoadShedHandler` inalterado, a menos que seja renderizado em um `Response` antes:

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // Ordem de execução de entrada: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` em laços de manipuladores personalizados {#select-biased-in-custom-handler-loops}

Ao escrever laços de eventos priorizados personalizados, `select biased` sonda os ramos na ordem de declaração (`select` comum randomiza ramos prontos para equidade):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Limitações conhecidas {#known-limitations}

- Descarte de carga consciente de prioridade via cabeçalhos de requisição ainda não está implementado em `LoadShedLayer` (todas as requisições são tratadas uniformemente).
- Preempção de SLA entre locatários não está implementada em `WfqLayer`.

## Veja também {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — pipeline HTTP/1.1](./connection)
- [Modelo de erro](./error)
- [`core.net.proxy`](/pt-br/docs/stdlib/proxy) — limitadores de taxa independentes, disjuntor e orçamentos de nova tentativa.

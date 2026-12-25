---
sidebar_position: 10
title: Contrapressão e descarte de carga
description: "Contrapressão em três camadas (poll_ready / canais limitados / controle de fluxo). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (admissão por tempo de permanência), WFQ com reconhecimento de locatários."
locale: "pt-br"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/pt-br/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Três camadas de contrapressão (backpressure), nenhuma delas ocultável, todas
tipadas e explícitas.

Fontes:

- `core/net/weft/backpressure.vr` — camadas de limite fixo e
  admissão CoDel por tempo de permanência.
- `core/net/weft/adaptive.vr` — concorrência adaptativa
  Vegas.

## Modelo de três eixos {#three-axis-model}

| Eixo | Onde | Mecanismo |
|---|---|---|
| 1. `Service.poll_ready` | Nível do protocolo `Service` | Retorna `Pending` (capacidade) ou `Err(Overloaded)` (rejeição). |
| 2. Canais de berçário (nursery) limitados | Comunicação entre tarefas | O produtor bloqueia quando a fila a jusante está cheia. |
| 3. Controle de fluxo de transporte | Nível de rede | `WINDOW_UPDATE` do HTTP/2, créditos de stream do HTTP/3, janela de recepção TCP. |

Filas ocultas (`mpsc` ilimitado, disparo ansioso do tipo spawn-and-forget) são
**impossíveis** de introduzir por construção — o canal limitado do Verum
é o padrão e a variante ilimitada não está na biblioteca padrão pública.

## Camada 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Limita as requisições disponíveis a um inteiro fixo.

```verum
// Um semáforo ativo, não um limite armazenado: a camada retém as permissões,
// portanto a contagem em voo é a do semáforo, sem nada para manter em
// sincronia paralelamente.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Comportamento:

- Rastreia a contagem atual disponível.
- `poll_ready` retorna `Pending` quando está no limite.
- `call` incrementa antes de despachar e decrementa depois.

Caso de uso: proteger um serviço a jusante que possui um limite de
concorrência conhecido (por exemplo, um banco de dados com um pequeno pool de conexões).

## Camada 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Limitador de taxa por balde de fichas (token bucket).

```verum
// Não há `RateConfig`. Os dois números são argumentos do construtor
// e o que a camada mantém é o balde em execução.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Comportamento:

- Reabastece fichas à taxa de `rps` por segundo.
- Limita o balde a `burst`.
- `poll_ready` retorna `Pending` até que uma ficha esteja disponível.
- `call` consome uma ficha.

A semântica de `Pending` significa que um cliente ciente de contrapressão (ou
camada a montante) enxerga o limite como uma fila, não como uma rejeição. Para
rejeitar em vez disso, envolva o serviço interno com `LoadShedLayer`.

## Camada 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Converte `Pending` vindo do interior em `Err(Overloaded)` imediato.

```verum
// Não é genérica, e não envolve o serviço interno — é um simples
// valor de política que a pilha consulta, carregando o Retry-After que
// anunciará quando descartar carga.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 segundo
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Um `poll_ready == Pending` do serviço interno traduz-se imediatamente para
`call(req) -> Err(Overloaded)`. A resposta do framework é
`503 Service Unavailable`, com `retry_after_seconds` como o cabeçalho
`Retry-After`.

Caso de uso: servidores de borda que preferem falha rápida (fast-fail) a enfileiramento indefinido.
O cliente tenta novamente após o atraso sugerido, liberando o servidor
de manter profundidade de fila.

## Camada 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

O algoritmo de limites de concorrência da Netflix (Vegas), portado.

```verum
public type AdaptiveConcurrencyLayer is { /* opaco */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Comportamento:

- Mede continuamente o RTT mínimo (`alpha`) e o RTT atual.
- Se o RTT atual estiver subindo em relação a `alpha` — sugerindo acúmulo
  de fila a jusante — estreita o limite de concorrência.
- Se o RTT atual estiver igual ou abaixo de `alpha` — a capacidade não é o
  gargalo — amplia o limite.
- Os limites escalam até um teto, descem até um piso, com um passo amortecido.

Autoajuste: nenhum `max` manual para calibrar. Combine com `LoadShedLayer` para
casos de uso de borda onde a rejeição é preferida ao enfileiramento sob
sobrecarga.

## Camada 1: `CoDelLayer` — admissão por tempo de permanência {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel na camada de aplicação.

```verum
// Não há `CoDelConfig` nem piso `min_concurrency`. Os dois
// parâmetros ajustáveis ficam na camada ao lado do estado em execução.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // alvo 5 ms, intervalo 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Comportamento:

- Lê o cabeçalho `x-weft-submitted-at` carimbado pelo listener
  para calcular o tempo de permanência por requisição.
- Rastreia o tempo de permanência p95.
- Se o p95 exceder `target_ms` por `interval_ms` segundos consecutivos,
  estreita o limite de concorrência interno em 25 %.
- Se o p95 permanecer abaixo por `interval_ms`, amplia em 25 %, até
  o teto que o interior permitir.

Caso de uso: proteger a aplicação contra bufferbloat na
camada de aplicação, independentemente do gerenciamento de filas no nível do kernel.

## Admissão ponderada por locatário {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` cria um controlador de admissão. O
quantum padrão de `WfqLayer.new()` é 1.000 microssegundos. Registre um
peso positivo com `register_tenant(name, weight)`. Atualizar um peso
preserva o crédito acumulado do locatário.

Cada chamada `admit(tenant, cost_us)` adiciona `quantum × weight` ao crédito
daquele locatário. Se o saldo cobrir o custo positivo, o controlador deduz o
custo e admite a requisição. Caso contrário, ele mantém o crédito para a próxima
tentativa. Um custo não positivo é rejeitado. Locatários não registrados compartilham o
saldo `_default` quando um padrão tiver sido registrado. Sem um padrão,
requisições de locatários não registrados com custo positivo são admitidas.

O handler lê `x-weft-tenant` e `x-weft-cost-us`. Um locatário ausente
seleciona `_default`. Um custo ausente ou não analisável seleciona o quantum
configurado. Uma recusa retorna `WeftError.Overloaded` ao chamador.

## `select biased` para o laço de eventos de handler {#select-biased-for-handler-event-loop}

Para autores de handlers que escrevem laços de eventos de conexão:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` verifica os ramos na ordem de declaração; sem `biased`,
o runtime aleatoriza a ordem dos ramos para evitar inanição (starvation). Use `biased`
para priorização explícita, `select` simples para justiça.

## Ordem de composição {#composition-order}

Uma pilha típica de contrapressão para servidor de borda:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // ou .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // alvo de 5 ms, intervalo de 100 ms
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // inicial/mínimo/máximo
    .layer(LoadShedLayer.default())              // converte Pending em Err
    .build();
```

De fora para dentro:

1. WFQ escalona entre locatários — porta de justiça.
2. CoDel estreita a concorrência interna sob bufferbloat — porta de saúde.
3. Vegas adapta o limite de concorrência — porta de capacidade.
4. LoadShed converte qualquer `Pending` restante em 503 — porta de falha rápida.

## Política de descarte de carga {#load-shedding-policy}

Quando `poll_ready() == Err(Overloaded)`, o framework responde:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` com um cabeçalho
  `Retry-After` (segundos).
- WebSocket: quadro `Close` com código 1013 (Try Again Later).
- Connect / gRPC: status `RESOURCE_EXHAUSTED` mais a dica de
  nova tentativa equivalente.

O valor de retry-after é obtido da dica da camada que falhou, ou
assume uma constante específica da camada como padrão.

## Estado {#status}

- **Implementação**: ConcurrencyLimit, RateLimit, LoadShed, Vegas
  adaptativo, CoDel e WFQ estão implementados; a priorização de SLA
  entre locatários ainda não está implementada.
- **Conformidade**: os testes `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission` e `slow_loris_pool_exhaustion` estão passando.

## Documentação relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — pipeline HTTP/1.1](./connection)
- [Modelo de erro](./error)

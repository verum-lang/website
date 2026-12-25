---
sidebar_position: 12
title: Teste de Simulação Determinística
description: Engenharia de qualidade de nível TigerBeetle. Relógio com semente, RNG, rede simulada com injeção de caos, reprodução exata bit a bit a partir de uma única semente. Captura bugs de lógica que testes unitários não alcançam.
locale: "pt-br"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "ddb3bb8d62d7b2eb"
slug: "/pt-br/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

O Teste de Simulação Determinística (DST — Deterministic Simulation Testing) é o mecanismo
de qualidade subestimado por trás do VOPR de 1.000 núcleos da TigerBeetle rodando 2 milênios
simulados por dia, da contagem próxima a zero de bugs que escapam aos clientes no
FoundationDB e do hipervisor determinístico comercial da Antithesis.

Para um framework verificável por construção como o Weft, o SMT captura
bugs de implementação e o DST captura bugs de lógica na especificação.

Fonte: `core/net/weft/dst.vr`.

## Por que DST? {#why-dst}

Testes unitários provam que a implementação corresponde à especificação nos casos
que o autor do teste lembrou de escrever. Eles deixam escapar:

- Condições de corrida na árvore de supervisores (OneForAll reiniciando
  filhos na ordem "errada" sob falha simultânea).
- Vazamento de tarefas quando o período de carência do cancelamento expira sob latência
  de caos.
- OOM no caminho de contrapressão quando um serviço a montante está muito lento e
  a taxa de chegada é muito alta.
- Inconsistência na reutilização do pool de conexões sob estouro de prazo e
  fechamento simultâneos.

O DST substitui três fontes de não determinismo por alternativas
baseadas em semente:

1. **Tempo** — `TestClock` retorna o tempo da simulação, não o relógio de parede.
2. **Aleatoriedade** — `SeededRng` alimenta todo consumidor aleatório (jitter de LB,
   backoff, escolha de subprotocolo, decisões de HPACK).
3. **Rede** — `SimNetwork` troca `TcpStream` por um duto simulado
   com botões de injeção para latência, descarte, reordenação e partição.

Além disso, um `TaskSchedule` força cada ordem de evento de poll / yield a
corresponder a uma intercalação com semente — duas sementes idênticas reproduzem
exatamente a mesma execução bit a bit.

## `TestClock` — tempo com semente {#testclock-seeded-time}

```verum
public type TestClock is { /* opaco */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, by: Duration);
    public fn now_ns(&self) -> Int;
}
```

Dentro de um teste DST, cada chamada `Instant.now()` retorna o tempo da
simulação. `TestClock.advance` avança a simulação, disparando quaisquer
temporizadores cujo prazo esteja dentro da janela de avanço.

```verum
let clk = TestClock.seeded(0x1234abcd);
clk.advance(Duration.from_millis(250));
assert(clk.now_ns() == 250_000_000);
```

## `SeededRng` — aleatoriedade determinística {#seededrng-deterministic-randomness}

```verum
public type SeededRng is { /* opaco */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, max: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Garantia de reprodutibilidade: a mesma semente produz o mesmo fluxo de bytes
entre execuções, compilações e plataformas. O simulador usa uma única
instância de RNG e a encadeia por cada consumidor, de modo que a ordem
de consumo aleatório faz parte do escalonamento determinístico.

## `NetworkEvent` — primitivos de caos {#networkevent-chaos-primitives}

```verum
// Um evento é o que acontece com UMA operação, não uma regra com uma
// probabilidade anexada — as probabilidades vivem em SimNetworkConfig e
// o fluxo já as sorteou.
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss                      // descarta este envio ou recebimento
    | Reorder                         // troca com a próxima op pendente
    | LatencySpike(Duration)          // atraso longo pontual
    | PeerPartition { until_ms: Int } // isola completamente do par
    | PeerReset;                      // força RST do par
```

`PacketLoss` e `Reorder` não carregam nada: quando um evento passa a existir,
os dados já foram lançados para essa operação. `PeerPartition` isola o
par até um prazo em vez de dividir um conjunto nomeado de endpoints — o
simulador modela uma conexão, portanto não há listas `side_a` / `side_b`.

Os eventos de rede são transmitidos em fluxo para o simulador. O simulador
os aplica aos bytes disponíveis em ordem, de forma determinística.

```verum
// Inteiros por milhar (permille), não taxas Float: um simulador determinístico que
// recebe uma semente não deve comparar floats para decidir se descarta.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;    // silencioso: 100 us, sem perda
    public fn chaos() -> SimNetworkConfig {
        SimNetworkConfig {
            packet_loss_permille: 5,      // 0,5%
            mean_latency_us: 1_000,       // 1 ms
            reorder_permille: 10,         // 1%
            partition_permille: 1,        // 0,1%
        }
    }
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
}

public type NetworkEventStream is { /* opaco */ };

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

## Escalonadores {#schedulers}

`TaskSchedule` define qual tarefa recebe o próximo slot de `poll`:

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, ready_count: Int) -> Int;
};

public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
    public fn pick_next(&self, ready_count: Int) -> Int;
}
```

Um teste pode escolher o escalonador (round-robin para justiça, aleatório para
caos) além da semente para conduzir toda a intercalação.

## `WeftSimulator` — o ponto de entrada {#weftsimulator-the-entry-point}

```verum
// Sem campo `scheduler` — o determinismo vem do relógio e do rng com
// semente, e não há TaskSchedule para entregar.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;        // rede silenciosa
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;  // rede com caos
}

public type WeftSimulator is { /* opaco */ };

implement WeftSimulator {
    public fn new(cfg: SimConfig) -> WeftSimulator;
    public fn run<App>(app: App);                        // executa o app do usuário dentro da sim
    public fn advance(&self, by: Duration);              // avança um passo da simulação
    public fn check<F>(&self, predicate: F);             // registra uma propriedade para verificar
    public fn invariants_ok(&self) -> Bool;              // todas as verificações se mantiveram do início ao fim
    public fn assert_invariant<F>(&self, predicate: F);  // asserção única
}
```

## Padrão de teste de propriedade {#property-test-pattern}

```verum
@test(dst, seed = 0x1234abcd, iterations = 1_000_000)
async fn property_no_connection_leak(
    events: Gen<List<NetworkEvent>>,
    schedule: Gen<TaskSchedule>,
) {
    // `SimConfig` tem exatamente três campos — clock, rng, network — e
    // uma única semente conduz todos os três, o que torna uma execução reproduzível:
    let sim = WeftSimulator.new(SimConfig.from_seed(seed));
    // ...ou `SimConfig.chaos_from_seed(seed)` para a predefinição de perda + latência +
    // reordenação + partição. Para ajustar manualmente:
    //
    //   SimConfig {
    //       clock:   TestClock.seeded(seed),
    //       rng:     SeededRng.new(seed),
    //       network: SimNetworkConfig.default()
    //                    .with_packet_loss_permille(5)
    //                    .with_mean_latency_us(800)
    //                    .with_reorder_permille(2)
    //                    .with_partition_permille(1),
    //   }
    // Não há `run` nem `assert_invariant`. O CHAMADOR conduz:
    // `advance(by: Duration)` move o relógio com semente e incrementa o contador
    // de ticks, e `check` registra uma violação sem abortar.
    //
    // `check<F: fn() -> Bool>(&self, invariant: F)` recebe uma closure
    // NULÁRIA — ela não recebe o simulador, portanto o predicado captura
    // o estado de que precisar.
    for _ in range(0, 10_000) {
        step_my_server_app(&sim);
        sim.check(|| my_app_connections_all_properly_closed());
    }

    // `check` apenas REGISTRA; pergunte ao final, e informe a contagem de ticks
    // para que uma semente com falha seja reproduzível até o passo exato.
    assert(sim.invariants_ok(), &f"invariant broke after {sim.ticks()} ticks");
}
```

A configuração do simulador usa estes tipos e métodos:

* o campo de rede recebe um **`SimNetworkConfig`**, não um `SimNetwork`.
  `SimNetwork` é um tipo diferente em um subsistema diferente
  (`core/net/quic/transport/abstraction.vr`, o simulador de datagramas QUIC)
  e não possui `with_events`. O controle do DST do Weft é
  `SimNetworkConfig`, com predefinições `default()` / `chaos()` e
  construtores por dimensão;
* `SimConfig` não tem **nenhum campo `scheduler`**. A política de escalonamento é um
  objeto separado — `RoundRobinSchedule.new()` ou
  `RandomSchedule.new(rng)` — e o `TaskSchedule` gerado é entregue
  à execução, não à configuração.

Cada iteração:

1. Gera uma nova semente.
2. Gera uma lista de eventos e um escalonamento a partir da semente.
3. Inicializa o aplicativo de servidor do usuário dentro do simulador.
4. Conduz a simulação até a conclusão (filas drenadas, sem temporizadores
   pendentes, todas as tarefas geradas concluídas).
5. Avalia o invariante. Uma falha despeja a semente para reprodução.

## Catálogo de propriedades {#property-catalogue}

O módulo DST pré-registra as propriedades normativas do framework
por nome simbólico para que a fazenda de CI possa agregar taxas de falha:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text =
    "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text =
    "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text =
    "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

Um novo invariante entra no catálogo sendo adicionado aqui — essa é a
etapa de "registro".

## Reprodução a partir da semente {#replay-from-seed}

Quando uma propriedade falha, o simulador despeja:

- a semente,
- o rastro de escalonamento,
- o fluxo de eventos de rede,
- o instantâneo do estado final.

Uma segunda invocação com a mesma semente reproduz a falha
bit a bit. O simulador inclui uma passagem de redução (shrinking) que
minimiza deterministicamente a lista de eventos preservando a
violação da propriedade.

## Metas de escala em CI {#ci-scale-targets}

A cadência pretendida:

| Pipeline | Iterações | Tempo de parede | Cadência |
|---|---|---|---|
| Por PR | 1 000 sementes únicas por propriedade | ~10 minutos | Todo PR |
| Noturno | 1 000 000 sementes por propriedade | ~6 horas em uma fazenda de 64 núcleos | Noturno |
| Contínuo | ilimitado, distribuído por uma fazenda de 1 000 núcleos | 24/7 em segundo plano | Sempre ativo |

Contraexemplos são confirmados em um corpus de regressão para que compilações futuras
reexecutem primeiro as sementes propensas a falhas.

## Diferenças em relação à engenharia de caos {#differences-from-chaos-engineering}

| Aspecto | Caos real (ex.: Jepsen) | DST |
|---|---|---|
| Velocidade | Relógio de parede real | 1000x mais rápido (sem E/S) |
| Determinismo | Não determinístico, difícil de reproduzir | Reprodução exata bit a bit |
| Custo de recursos | Cluster de nós | Processo único |
| Escopo | Nível de sistema distribuído | Corretude de processo único |
| Melhor para | Comportamento operacional, latência do mundo real | Invariantes de lógica, condições de corrida |

Ambos são valiosos. O DST vem a montante — ele captura o que testes unitários deixam passar
antes que qualquer execução de caos seja desperdiçada nisso.

## Estado {#status}

- **Implementação**: os primitivos do simulador (`TestClock`, `SeededRng`,
  `SimNetworkConfig`, `TaskSchedule`, `WeftSimulator`) estão implementados;
  execução distribuída em CI multinó, autocuradoria do corpus por propriedade
  e redução (shrinking) de contraexemplos ainda não estão implementadas.
- **Conformidade**: teste `dst_basic` passando.

## Documentação relacionada {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Contrapressão](./backpressure)

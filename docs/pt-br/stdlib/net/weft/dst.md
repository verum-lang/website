---
sidebar_position: 12
title: Teste de Simulação Determinística
description: Relógio com semente, PRNG determinístico, fluxo de eventos de rede com injeção de falhas, escalonadores determinísticos de tarefas e verificador de invariantes para servidores Weft.
status: partial
status_detail: "core-tests/net/weft/dst passa no interpretador cobrindo o avanço de TestClock, a reprodução determinística de SeededRng e os builders de SimNetworkConfig; a execução completa de simulação multitarefa e a paridade AOT nativa exigem validação separada."
locale: "pt-br"
canonicalId: "stdlib/net/weft/dst"
canonicalSha256: "12e0652e5b161db1"
slug: "/pt-br/docs/stdlib/net/weft/dst"
---

# `core.net.weft.dst` {#core-net-weft-dst}

`core.net.weft.dst` fornece blocos de construção para Teste de Simulação Determinística (DST — Deterministic Simulation Testing) para que a lógica de protocolo e de servidor possa ser exercitada sob tempo, aleatoriedade, injeção de falhas e intercalação de tarefas reproduzíveis.

## Início rápido {#quick-start}

Avance um `TestClock` com semente e verifique que duas instâncias de `SeededRng` com a mesma semente produzem sorteios idênticos:

```verum
mount core.net.weft.dst.{SeededRng, TestClock};
mount core.time.duration.{Duration};

fn main() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);

    let r1 = SeededRng.new(42_u64);
    let r2 = SeededRng.new(42_u64);
    let a = r1.next_u64();
    let b = r2.next_u64();
    assert_eq(a, b);
    print(f"weft dst ok: now_ns={clk.now_ns()}, draw={a}\n");
}
```

## Por que DST {#why-dst}

Testes unitários cobrem cenários previstos, enquanto a simulação com semente explora intercalações raras:

- Ordem de reinicialização do supervisor sob falhas simultâneas de filhos.
- Expiração do prazo de carência de cancelamento interagindo com pares a jusante travados.
- Saturação de contrapressão sob altas taxas de chegada e upstreams lentos.
- Remoção no pool de conexões competindo com timeouts de ociosidade e reinicializações de pares.

`core.net.weft.dst` substitui quatro fontes de não determinismo por primitivas com semente:

1. **Tempo** — `TestClock` avança deterministicamente em nanossegundos.
2. **Aleatoriedade** — `SeededRng` gera sequências reproduzíveis de inteiros e lançamentos de moeda.
3. **Falhas de rede** — `SimNetworkConfig` + `NetworkEventStream` emitem eventos reproduzíveis de perda de pacotes, reordenação, partição (`until_ms: 500`) e latência com jitter (as variantes `NoEvent`, `LatencySpike` e `PeerReset` também são definidas em `NetworkEvent` para harnesses personalizados).
4. **Escalonamento** — `TaskSchedule` (`RoundRobinSchedule`, `RandomSchedule`) controla a ordem de sondagem de tarefas prontas.

## `TestClock` {#testclock}

```verum
// Implementa `Clone`.
public type TestClock is { /* opaco */ };

implement TestClock {
    public fn seeded(seed: UInt64) -> TestClock;
    public fn advance(&self, delta: Duration);
    public fn now_ns(&self) -> Int;
    public fn as_instant(&self) -> Instant;
}
```

```verum
mount core.net.weft.dst.{TestClock};
mount core.time.duration.{Duration};

fn advance_clock() {
    let clk = TestClock.seeded(0x1234abcd_u64);
    clk.advance(Duration.from_millis(250));
    assert_eq(clk.now_ns(), 250_000_000);
}
```

## `SeededRng` {#seededrng}

```verum
// Implementa `Clone`.
public type SeededRng is { /* opaco */ };

implement SeededRng {
    public fn new(seed: UInt64) -> SeededRng;
    public fn next_u64(&self) -> UInt64;
    public fn next_u32(&self) -> UInt32;
    public fn next_bounded(&self, bound: Int) -> Int;
    public fn flip(&self) -> Bool;
}
```

Uma única semente produz a mesma sequência entre execuções e plataformas.

## `NetworkEvent`, `SimNetworkConfig` e `NetworkEventStream` {#networkevent-simnetworkconfig-and-networkeventstream}

```verum
public type NetworkEvent is
    | NoEvent
    | LatencyDelay(Duration)
    | PacketLoss
    | Reorder
    | LatencySpike(Duration)
    | PeerPartition { until_ms: Int } // `until_ms` é privado fora de `core.net.weft.dst`
    | PeerReset;

// Inteiros em por mil (partes por 1000) evitam deriva de ponto flutuante entre plataformas.
// Todos os campos são privados; construa e configure via builders. Implementa `Clone`.
public type SimNetworkConfig is {
    packet_loss_permille: Int,
    mean_latency_us:      Int,
    reorder_permille:     Int,
    partition_permille:   Int,
};

implement SimNetworkConfig {
    public fn default() -> SimNetworkConfig;   // 100 us de latência, 0 perda/reordenação/partição
    public fn chaos() -> SimNetworkConfig;     // 0,5% de perda, 1 ms de latência, 1% de reordenação, 0,1% de partição
    public fn with_packet_loss_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_mean_latency_us(self, us: Int) -> SimNetworkConfig;
    public fn with_reorder_permille(self, permille: Int) -> SimNetworkConfig;
    public fn with_partition_permille(self, permille: Int) -> SimNetworkConfig;
}

// Os campos são privados; construa via `NetworkEventStream.new(...)`.
public type NetworkEventStream is {
    config: SimNetworkConfig,
    rng:    SeededRng,
};

implement NetworkEventStream {
    public fn new(rng: SeededRng, config: SimNetworkConfig) -> NetworkEventStream;
    public fn next_event(&self) -> NetworkEvent;
}
```

Observe que `SimNetworkConfig` do Weft é distinto de `core.net.quic.transport.SimNetwork` (o simulador em memória de datagramas UDP QUIC).

## Escalonadores determinísticos (`TaskSchedule`) {#deterministic-schedulers-taskschedule}

```verum
public type TaskSchedule is protocol {
    fn pick_next(&self, n_ready: Int) -> Int;
};

// Ambos os tipos implementam `TaskSchedule`; os campos são privados.
public type RoundRobinSchedule is { /* ... */ };
public type RandomSchedule is { rng: SeededRng };

implement RoundRobinSchedule {
    public fn new() -> RoundRobinSchedule;
}

implement RandomSchedule {
    public fn new(rng: SeededRng) -> RandomSchedule;
}
```

## `SimConfig` e `WeftSimulator` {#simconfig-and-weftsimulator}

```verum
// Os campos são privados; passe `SimConfig` para `WeftSimulator.new(...)` e leia
// handles clonados via `sim.clock()` e `sim.rng()`.
public type SimConfig is {
    clock:   TestClock,
    rng:     SeededRng,
    network: SimNetworkConfig,
};

implement SimConfig {
    public fn from_seed(seed: UInt64) -> SimConfig;
    public fn chaos_from_seed(seed: UInt64) -> SimConfig;
}

public type WeftSimulator is { /* opaco */ };

implement WeftSimulator {
    public fn new(config: SimConfig) -> WeftSimulator;
    public fn clock(&self) -> TestClock;
    public fn rng(&self) -> SeededRng;
    public fn advance(&self, by: Duration);
    public fn check<F: fn() -> Bool>(&self, invariant: F);
    public fn invariants_ok(&self) -> Bool;
    public fn ticks(&self) -> Int;
}
```

`SimConfig` armazena `clock`, `rng` e `network` de forma privada (não há campo `scheduler`; instancie `RoundRobinSchedule` ou `RandomSchedule` separadamente). `WeftSimulator` é conduzido pelo chamador: avance o tempo virtual com `advance(by)`, registre invariantes por meio de closures nulárias passadas a `check(|| ...)` e faça a asserção `sim.invariants_ok()` ao final.

```verum
mount core.net.weft.dst.{
    SimConfig, SimNetworkConfig, WeftSimulator, NetworkEventStream, RandomSchedule,
};
mount core.time.duration.{Duration};

fn run_simulation_seed(seed: UInt64) {
    let cfg = SimConfig.chaos_from_seed(seed);
    let sim = WeftSimulator.new(cfg);
    let events = NetworkEventStream.new(sim.rng(), SimNetworkConfig.chaos());
    let _sched = RandomSchedule.new(sim.rng());

    let mut step = 0;
    while step < 1_000 {
        let _ev = events.next_event();
        sim.advance(Duration.from_millis(1));
        sim.check(|| true);
        step = step + 1;
    }

    assert(sim.invariants_ok(), &f"invariant violated after {sim.ticks()} ticks (seed={seed})");
}
```

## Nomes padrão de propriedades {#standard-property-names}

`core.net.weft.dst` exporta identificadores canônicos de propriedades para relatórios de testes:

```verum
public const PROPERTY_NO_TASK_LEAK: Text = "no_task_leak";
public const PROPERTY_NO_MESSAGE_LOSS: Text = "no_message_loss";
public const PROPERTY_GRACEFUL_SHUTDOWN_ZERO_DROP: Text = "graceful_shutdown_zero_drop";
public const PROPERTY_SUPERVISOR_EVENTUALLY_RECOVERS: Text = "supervisor_eventually_recovers";
public const PROPERTY_BACKPRESSURE_NEVER_OOM: Text = "backpressure_never_OOM";
public const PROPERTY_CANCEL_REACHES_ALL_CHILDREN: Text =
    "cancel_signal_reaches_all_children_within_grace";
```

## DST vs. engenharia de caos ao vivo {#dst-vs-live-chaos-engineering}

| Aspecto | Teste de caos ao vivo | Simulação determinística (`dst`) |
| --- | --- | --- |
| Velocidade do relógio | Relógio real de parede | `TestClock` virtual (ordens de grandeza mais rápido) |
| Reprodutibilidade | Não determinística | Reprodução exata bit a bit a partir de uma única semente `UInt64` |
| Pegada de recursos | Cluster multi-nó | Processo único |
| Valor principal | Validação operacional e de infraestrutura | Invariantes de protocolo, concorrência e máquinas de estados |

## Limitações conhecidas {#known-limitations}

- Redução automática de contraexemplos (shrinking) e orquestração distribuída de execução de sementes não estão implementadas em `core.net.weft.dst`; os chamadores conduzem os laços de simulação diretamente e registram as sementes com falha.

## Veja também {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Listener](./listener)
- [Contrapressão e descarte de carga](./backpressure)

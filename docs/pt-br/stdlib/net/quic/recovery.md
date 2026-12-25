---
sidebar_position: 6
title: "Recuperação QUIC (RFC 9002)"
description: "Detecção de perda, estimativa de RTT, recuo de PTO e os controladores de congestionamento NewReno / CUBIC / BBR."
locale: "pt-br"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/pt-br/docs/stdlib/net/quic/recovery"
---

# Recuperação QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa a disciplina de detecção de perda e
controle de congestionamento do QUIC. Ela se divide em três responsabilidades:

- **Detecção de perda** — decidir quais pacotes enviados foram perdidos.
- **Estimativa de RTT** — RTT suavizado + variância + RTT mínimo.
- **Controle de congestionamento** — orçamento de bytes disponíveis e cadenciamento (pacing).

A estrutura do módulo espelha a especificação:

| Arquivo | Especificação | Papel |
|---------|---------------|-------|
| `recovery/pn_space.vr` | §2-§3 | Estado `PnSpace` por espaço, rastreamento de enviados/ACK |
| `recovery/rtt.vr` | §5.3 | Estimador de RTT ponderado exponencialmente |
| `recovery/loss_detection.vr` | §6 | Temporizador PTO + detecção de pacotes perdidos |
| `recovery/cc/mod.vr` | §7 | Protocolo `CongestionCtrl` + constantes de janela |
| `recovery/cc/new_reno.vr` | §7 | Algoritmo obrigatório da RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Controlador opcional |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Controlador opcional |

## Espaço de números de pacote {#packet-number-space}

Cada espaço de PN (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`,
`PnSpaceKind.Application`) executa rastreamento independente de números de pacote e ACK em
`PnSpace` (`core.net.quic.recovery.pn_space`):

```verum
public type PnSpaceKind is Initial | Handshake | Application;

public type PnSpace is {
    kind:                   PnSpaceKind,
    next_pn:                UInt64,
    largest_acked_received: Maybe<UInt64>,
    ack_ranges:             AckRanges,
    ecn_ect0:               UInt64,
    ecn_ect1:               UInt64,
    ecn_ce:                 UInt64,
    largest_acked_sent:     Maybe<UInt64>,
    sent_packets:           List<SentPacketInfo>,
    discarded:              Bool,
};
```

`PnSpace.next_packet_number()` aloca números de pacote estritamente crescentes
e verifica `pn_monotonic_ok()` (`next_pn > largest_acked_sent`). O teorema V4
([`v4_pn_monotonic_theorem`](#references)) verifica que incrementar
`next_pn` preserva a monotonicidade estrita por espaço.

Quando um estágio do handshake é concluído (Initial → Handshake, Handshake →
Application), `LossDetection.on_keys_discarded(kind)` invoca
`PnSpace.discard()` — definindo `discarded = true`, limpando `sent_packets`,
redefinindo `ack_ranges` para `AckRanges.empty()` e limpando o estado do temporizador
do espaço — enquanto a máquina de estados da conexão descarta as chaves de proteção
de pacote correspondentes.

## Estimador de RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:   UInt64,
    smoothed_us: UInt64,
    rttvar_us:   UInt64,
    min_rtt_us:  UInt64,
    has_sample:  Bool,
};
```

Estado inicial (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) e
`rttvar_us = 166_500` (166,5 ms). A primeira chamada `on_rtt_sample(latest_us,
ack_delay_us)` define `smoothed_us = latest_us`, `rttvar_us = latest_us >>
1` e `min_rtt_us = latest_us`. Amostras subsequentes atualizam `min_rtt_us` e
aplicam a EWMA padrão:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Os getters `smoothed()`, `rttvar()`, `min_rtt()` e `latest()` convertem os
campos em microssegundos para `Duration`; `has_first_sample()` informa se uma
amostra já foi registrada. Veja [`rtt_ewma_progression`](#references).

## Detecção de perda (§6) {#loss-detection-6}

Dois sinais marcam um pacote não confirmado com `packet_number <= largest_acked`
como perdido:

1. **Limiar de pacotes:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Limiar de tempo:** o tempo decorrido desde `packet.time_sent` é pelo menos
   `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` com `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` e `K_GRANULARITY_US = 1_000` (1 ms).

O PTO (Probe Timeout) dispara quando nenhum ACK chega dentro da janela de RTT
esperada:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Ao expirar o temporizador, `on_timer` incrementa `pto_count` (limitado a
`MAX_PTO_BACKOFF = 8`), notifica o controlador de congestionamento via `cc.on_pto(now)`,
rearma o temporizador e retorna `Maybe.Some(kind)` para o espaço que deve
emitir pacotes de sondagem (como um quadro `PING`). Qualquer ACK que reconheça
novamente um pacote que solicita ACK redefine `pto_count = 0`.

API (chamadores externos constroem listas de intervalos de ACK via `AckRanges.empty().insert_pn(...)`
e passam `ranges.as_list()` para `on_ack_received`; os campos de `SentPacketInfo` são
privados a `core.net.quic.recovery.pn_space`, e `on_packet_sent` é acionado
por `core.net.quic` via `SentPacketInfo.from_sent_frames`):

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

let mut ld = LossDetection.new();
let mut cc = NewReno.new();
let now = Instant.now();

let ranges = AckRanges.empty().insert_pn(1_u64);
let retransmit = ld.on_ack_received(
    PnSpaceKind.Application,
    1_u64,
    ranges.as_list(),
    0_u64,
    now.clone(),
    &mut cc,
);
if let Maybe.Some(space) = ld.on_timer(now, &mut cc) {
    // envia pacote(s) de sondagem em `space`
}
```

Veja [`loss_detection_surface`](#references) e
[`loss_detection_pto`](#references).

## Protocolo de controle de congestionamento {#congestion-control-protocol}

Todas as três implementações satisfazem o protocolo `CongestionCtrl` em
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // orçamento de bytes disponíveis
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/s; 0 = ilimitado
};
```

`core.net.quic.connection_sm` instancia `NewReno` por padrão. `NewReno.new()`,
`Cubic.new()` e `Bbr.new()` implementam `CongestionCtrl` e podem ser
fornecidos diretamente como `&mut dyn CongestionCtrl` a `LossDetection` e
`AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Constantes em `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Estados: **slow start** aumenta `cwnd += acked_bytes` por ACK enquanto
`cwnd < ssthresh`. A perda de pacote reduz `cwnd` pela metade com piso de
`MIN_WINDOW_BYTES`, define `ssthresh = cwnd` e entra em **recuperação** (ignorando
reduções repetidas por perda até que o laço externo de recuperação chame
`exit_recovery_if_appropriate(acked_time_sent)`). Uma vez fora da recuperação,
**congestion avoidance** incrementa `cwnd` em
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` por ACK. `on_pto` não
altera `cwnd`; congestionamento persistente flui através de `on_packets_lost`.

`NewReno.window_min_ok()` verifica `cwnd >= MIN_WINDOW_BYTES`. O teorema V5
([`v5_newreno_window_theorem`](#references)) verifica que `cwnd >=
MIN_WINDOW_BYTES` vale na construção e na redução pela metade. Os KATs de rastreamento
([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) exercitam os cenários do Apêndice A
da RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) implementa a função de crescimento
cúbico com `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` e fator de convergência rápida
`CUBIC_FAST_CONV_FACTOR = 0.85`: `W_cubic(t) = C*(t-K)^3 + W_max` em que
`K = cbrt(W_max * (1 - β) / C)`. Veja [`cubic_surface`](#references),
[`cubic_typecheck`](#references) e [`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) implementa uma máquina de estados `Startup` / `Drain` /
`ProbeBw(ProbeBwPhase)` / `ProbeRtt` orientada por estimativas em janela de
taxa de entrega (`BandwidthFilter`) e RTT mínimo (`RttFilter`), além de
contabilização de perdas por época de RTT (`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`) que limita
`inflight_hi`. Veja [`bbr_state_machine`](#references),
[`bbr_surface`](#references) e [`bbr_typecheck`](#references).

`Bbr.phase()` retorna um instantâneo `BbrPhase` próprio; `estimated_bandwidth()`
e `estimated_min_rtt()` expõem os valores atuais dos filtros. Durante `ProbeBw`,
o ciclo de ganho de 8 etapas visita seis posições `Cruise(0..=5)`, uma posição `Up`
e uma posição `Down`. Quando a sondagem de largura de banda entra em `ProbeRtt`, o
controlador mantém essa fase por pelo menos 200 milissegundos
(`PROBE_RTT_DURATION`). Uma confirmação igual ou posterior a esse intervalo o retorna
para `ProbeBw(ProbeBwPhase.Cruise(0))`.

Um `PmtuTracker` separado em `core.net.quic.path_mtu` implementa o DPLPMTUD da RFC 8899
(`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
Ele mantém o tamanho de datagrama proposto ao longo de duas perdas de sondagem e transiciona para
`PmtuState.ErrorDown` na terceira perda; confirmar a sondagem antes desse
limite eleva o `plpmtu()` confirmado. `PmtuTracker` é uma máquina de estados
independente e ainda não está conectada diretamente ao bombeamento de envio da conexão.

## Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (reexportado por `core.net.quic`) fornece um limitador de taxa
baseado em balde de fichas (token-bucket) que desacopla "cwnd permite" de "enviar agora" para evitar
enfileiramento causado por rajadas no gargalo.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // teto de rajada e fichas iniciais
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Métodos (observe a ordem dos argumentos — bytes primeiro, depois `Instant`; `check` não
consome fichas, e `on_packet_sent` as drena):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // inicia cheio, taxa 0 (ilimitado)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Veja [`pacer_surface`](#references) e
[`pacer_refill_progression`](#references).

## Intervalos de ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` fornece `AckRanges`. `AckRanges.empty()` cria
um conjunto vazio de números de pacote. A operação consumidora `insert_pn(pn)` mantém
os intervalos em ordem decrescente e mescla entradas adjacentes. Inserir uma duplicata
preserva o conjunto. Por exemplo, inserir 9, 5, 6, 4 e 5 produz os intervalos fechados
`[9, 9]` e `[4, 6]`.

`contains(pn)` testa pertinência, `largest()` retorna `Maybe<UInt64>` e
`is_valid()` verifica a ordem dos extremos, a ordem estritamente decrescente dos intervalos e
a lacuna de pelo menos 2 entre vizinhos. `PnSpace.build_ack_frame(delay)`
obtém um instantâneo dos intervalos recebidos para transmissão; um conjunto vazio
produz `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Referências {#references}

- `vcs/specs/L2-standard/net/quic/recovery_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rtt_ewma_progression.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_surface.vr`
- `vcs/specs/L2-standard/net/quic/loss_detection_pto.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_monotonic.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_ack_path.vr`
- `vcs/specs/L2-standard/net/quic/pn_space_discard.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/new_reno_window_min.vr`
- `vcs/specs/L2-standard/net/quic/rfc9002_newreno_traces.vr`
- `vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr`
- `vcs/specs/L2-standard/net/quic/cubic_surface.vr`
- `vcs/specs/L2-standard/net/quic/cubic_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/rfc9438_cubic_traces.vr`
- `vcs/specs/L2-standard/net/quic/bbr_state_machine.vr`
- `vcs/specs/L2-standard/net/quic/bbr_surface.vr`
- `vcs/specs/L2-standard/net/quic/bbr_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/pacer_surface.vr`
- `vcs/specs/L2-standard/net/quic/pacer_refill_progression.vr`
- `vcs/specs/L2-standard/net/quic/pacer_typecheck.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_invariant.vr`
- `vcs/specs/L2-standard/net/quic/ack_ranges_insert_invariant.vr`
- `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
- `vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr`

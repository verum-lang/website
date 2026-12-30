---
sidebar_position: 6
title: "Recuperação QUIC (RFC 9002)"
description: "Detecção de perda, estimativa de RTT, recuo de PTO, controladores de congestionamento NewReno, CUBIC e BBR, cadenciamento por balde de fichas, intervalos ACK e DPLPMTUD."
status: partial
status_detail: "Detecção de perda, rastreamento de espaço PN, estimativa de RTT, intervalos ACK, controladores de congestionamento NewReno/CUBIC/BBR, cadenciamento (pacing) e PmtuTracker possuem cobertura parcial de conformidade no interpretador em core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/pt-br/docs/stdlib/net/quic/recovery"
---

# Recuperação QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa a detecção de perda do QUIC, estimativa de RTT, escalonamento de PTO e controle de congestionamento plugável, complementados por `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` e `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Submódulo | Especificação | Papel |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Rastreamento de enviados/ACK por espaço `PnSpace` e alocação monotônica de PN |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | `RttEstimator` ponderado exponencialmente |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Limiares de `LossDetection` e temporizador PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Protocolo `CongestionCtrl` e constantes de janela |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Controlador de referência `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Controlador de congestionamento `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Controlador de congestionamento `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` com balde de fichas |
| `core.net.quic.path_mtu` | RFC 8899 | Máquina de estados autônoma `PmtuTracker` DPLPMTUD |

## Início rápido {#quick-start}

Alimente amostras de RTT no `RttEstimator` da RFC 9002 e inspecione o RTT suavizado e o mínimo:

```verum
mount core.net.quic.recovery.rtt.{RttEstimator};

fn main() {
    let mut rtt = RttEstimator.new();
    assert(!rtt.has_first_sample());
    rtt.on_rtt_sample(20_000_u64, 0_u64);
    rtt.on_rtt_sample(25_000_u64, 2_000_u64);
    assert(rtt.has_first_sample());
    assert(rtt.min_rtt().as_micros() <= rtt.smoothed().as_micros());
    print(f"quic rtt ok: srtt={rtt.smoothed().as_micros()}us, min={rtt.min_rtt().as_micros()}us\n");
}
```

## Espaços de números de pacote (`pn_space`) {#packet-number-spaces-pnspace}

Cada espaço de cifragem (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) rastreia de forma independente pacotes enviados, intervalos ACK recebidos, contadores ECN e números de pacote monotônicos:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Todos os campos são privados e acessados por meio dos métodos de `PnSpace`.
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

`PnSpace.next_packet_number()` aloca números de pacote estritamente crescentes (`pn_monotonic_ok()` verifica `next_pn > largest_acked_sent`). Quando as chaves Initial ou Handshake são aposentadas, `LossDetection.on_keys_discarded(kind)` chama `PnSpace.discard()`, limpando `sent_packets`, reiniciando `ack_ranges` e descartando os temporizadores de recuperação daquele espaço.

## Estimador de RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` inicializa `smoothed_us = 333_000` (333 ms) e `rttvar_us = 166_500` (166,5 ms). A primeira chamada a `on_rtt_sample(latest_us, ack_delay_us)` define `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` e `min_rtt_us = latest_us`. Amostras subsequentes atualizam `min_rtt_us` e aplicam a EWMA da RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Os acessores `smoothed()`, `rttvar()`, `min_rtt()` e `latest()` retornam `Duration`; `has_first_sample()` informa se alguma amostra foi registrada.

## Detecção de perda e PTO (§6) {#loss-detection-and-pto-6}

Um pacote não reconhecido com `packet_number <= largest_acked` é declarado perdido quando qualquer um dos limiares é atingido:

1. **Limiar de pacote:** `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Limiar de tempo:** o tempo decorrido desde `time_sent` é pelo menos `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Probe Timeout (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Na expiração do temporizador, `on_timer` incrementa `pto_count` (limitado a `MAX_PTO_BACKOFF = 8`), chama `cc.on_pto(now)`, rearma o temporizador e retorna `Maybe.Some(space)` para emitir pacotes de sondagem. Reconhecer novamente um pacote que exige ACK redefine `pto_count` para `0`.

```verum
mount core.time.instant.{Instant};
mount core.net.quic.ack_ranges.{AckRanges};
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{PnSpaceKind};
mount core.net.quic.recovery.cc.new_reno.{NewReno};

fn step_recovery() {
    let mut ld = LossDetection.new();
    let mut cc = NewReno.new();
    let now = Instant.now();

    let ranges = AckRanges.empty().insert_pn(1_u64);
    let _retransmit = ld.on_ack_received(
        PnSpaceKind.Application,
        1_u64,
        ranges.as_list(),
        0_u64,
        now.clone(),
        &mut cc,
    );
    if let Maybe.Some(_space) = ld.on_timer(now, &mut cc) {
        // Emita pacotes de sondagem no espaço de números de pacote indicado.
    }
}
```

## Controle de congestionamento (`CongestionCtrl`) {#congestion-control-congestionctrl}

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

`NewReno.new()`, `Cubic.new()` e `Bbr.new()` implementam todos `CongestionCtrl`; passe-os como `&mut dyn CongestionCtrl` para os métodos de `LossDetection` e como um `&dyn CongestionCtrl` compartilhado para `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Constantes em `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) e fator de redução pela metade na perda `1/2`. A partida lenta soma `acked_bytes` enquanto `cwnd < ssthresh`; a perda reduz `cwnd` pela metade até o piso `MIN_WINDOW_BYTES`, define `ssthresh = cwnd` e entra em recuperação até que `exit_recovery_if_appropriate(acked_time_sent)` saia dela; a prevenção de congestionamento cresce `cwnd` em `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` verifica o invariante de piso da RFC 9002 §7.2.

### `Cubic` (RFC 9438) e `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** implementa crescimento cúbico da RFC 9438 com `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` e `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implementa `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (ciclo de 8 etapas: seis `Cruise(0..=5)`, um `Up`, um `Down`) e `ProbeRtt` (mantido por pelo menos `PROBE_RTT_DURATION = 200` ms) usando `BandwidthFilter` em janelas, `RttFilter` e contabilidade de perda de 2% por época de RTT. Consulte o estado via `phase()`, `estimated_bandwidth()` e `estimated_min_rtt()`.

## Cadenciamento (`core.net.quic.pacer`) e DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` desacopla a elegibilidade da janela de congestionamento da transmissão de pacotes em rajada:

```verum
// Todos os campos são privados e acessados por meio dos métodos de `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Construa com `Pacer.new(capacity_bytes)` ou `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), configure a taxa via `set_rate(rate_bps)` (`0` = ilimitado), teste a prontidão sem consumir via `check(bytes_requested, now)` e debite os bytes enviados via `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) implementa DPLPMTUD da RFC 8899 (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Ele retém um tamanho proposto através de duas sondagens perdidas, transiciona para `PmtuState.ErrorDown` na terceira perda consecutiva e eleva `plpmtu()` quando `on_probe_acked` tem sucesso. `PmtuTracker` é atualmente uma máquina de estados autônoma ainda não conectada diretamente à bomba de envio da conexão.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` rastreia números de pacote recebidos em intervalos fechados estritamente decrescentes e mesclados com lacuna ≥ 2. `AckRanges.empty().insert_pn(pn)` insere e aglutina números adjacentes (duplicatas são idempotentes); `contains(pn)`, `largest() -> Maybe<UInt64>` e `is_valid() -> Bool` inspecionam o conjunto, e `PnSpace.build_ack_frame(delay)` constrói o quadro de rede (retornando `Maybe.None` quando vazio).

## Veja também {#see-also}

- [Visão geral de `core.net.quic`](/pt-br/docs/stdlib/net/quic/) — mapa de módulos e status de conformidade.
- [Quadros QUIC](/pt-br/docs/stdlib/net/quic/frames) — layout de rede do quadro `ACK` e predicados de solicitação de ACK.
- [Pacotes QUIC](/pt-br/docs/stdlib/net/quic/packets) — truncamento de números de pacote e recuperação.

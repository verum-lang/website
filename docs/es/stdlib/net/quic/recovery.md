---
sidebar_position: 6
title: "Recuperación en QUIC (RFC 9002)"
description: "Detección de pérdidas, estimación de RTT, retroceso de PTO, controladores de congestión NewReno, CUBIC y BBR, control de ritmo por cubeta de tokens, rangos ACK y DPLPMTUD."
status: partial
status_detail: "La detección de pérdidas, el seguimiento de espacios PN, la estimación de RTT, los rangos ACK, los controladores de congestión NewReno/CUBIC/BBR, el control de ritmo (pacing) y PmtuTracker cuentan con cobertura parcial de pruebas de conformidad del intérprete en core-tests/net/quic/{ack_ranges, recovery, recovery/rtt, recovery/cc/new_reno, pacer, path_mtu}; la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "4a02fd84d261d4de"
slug: "/es/docs/stdlib/net/quic/recovery"
---

# Recuperación en QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa la detección de pérdidas de QUIC, estimación de RTT, planificación de PTO y control de congestión conectable, complementado por `core.net.quic.pacer` (RFC 9002 §7.7), `core.net.quic.ack_ranges` y `core.net.quic.path_mtu` (RFC 8899 DPLPMTUD).

| Submódulo | Especificación | Función |
| --- | --- | --- |
| `core.net.quic.recovery.pn_space` | RFC 9002 §2–§3 | Seguimiento por espacio `PnSpace` de envíos/ACKs y asignación monótona de PN |
| `core.net.quic.recovery.rtt` | RFC 9002 §5.3 | `RttEstimator` ponderado exponencialmente |
| `core.net.quic.recovery.loss_detection` | RFC 9002 §6 | Umbrales de `LossDetection` y temporizador PTO |
| `core.net.quic.recovery.cc` | RFC 9002 §7 | Protocolo `CongestionCtrl` y constantes de ventana |
| `core.net.quic.recovery.cc.new_reno` | RFC 9002 §7 | Controlador de referencia `NewReno` |
| `core.net.quic.recovery.cc.cubic` | RFC 9438 | Controlador de congestión `Cubic` |
| `core.net.quic.recovery.cc.bbr` | draft-ietf-ccwg-bbr | Controlador de congestión `Bbr` |
| `core.net.quic.pacer` | RFC 9002 §7.7 | `Pacer` por cubeta de tokens |
| `core.net.quic.path_mtu` | RFC 8899 | Máquina de estados independiente `PmtuTracker` DPLPMTUD |

## Inicio rápido {#quick-start}

Alimente muestras de RTT al `RttEstimator` de RFC 9002 e inspeccione el RTT suavizado y el mínimo:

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

## Espacios de números de paquete (`pn_space`) {#packet-number-spaces-pnspace}

Cada espacio de cifrado (`PnSpaceKind.Initial`, `PnSpaceKind.Handshake`, `PnSpaceKind.Application`) rastrea paquetes enviados, rangos ACK recibidos, contadores ECN y números de paquete monótonos de forma independiente:

```verum
public type PnSpaceKind is Initial | Handshake | Application;

// Todos los campos son privados y se accede a ellos mediante los métodos de `PnSpace`.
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

`PnSpace.next_packet_number()` asigna números de paquete estrictamente crecientes (`pn_monotonic_ok()` verifica `next_pn > largest_acked_sent`). Cuando se retiran las claves Initial o Handshake, `LossDetection.on_keys_discarded(kind)` llama a `PnSpace.discard()`, limpiando `sent_packets`, restableciendo `ack_ranges` y descartando los temporizadores de recuperación de ese espacio.

## Estimador de RTT (§5.3) {#rtt-estimator-5-3}

`RttEstimator.new()` inicializa `smoothed_us = 333_000` (333 ms) y `rttvar_us = 166_500` (166.5 ms). La primera llamada a `on_rtt_sample(latest_us, ack_delay_us)` establece `smoothed_us = latest_us`, `rttvar_us = latest_us >> 1` y `min_rtt_us = latest_us`. Las muestras siguientes actualizan `min_rtt_us` y aplican EWMA de RFC 9002 §5.3:

```text
adjusted = if latest >= min_rtt + ack_delay { latest - ack_delay } else { latest }
rttvar   = (3 * rttvar + |smoothed - adjusted|) / 4
smoothed = (7 * smoothed + adjusted) / 8
```

Los accesores `smoothed()`, `rttvar()`, `min_rtt()` y `latest()` devuelven `Duration`; `has_first_sample()` informa si se ha registrado alguna muestra.

## Detección de pérdidas y PTO (§6) {#loss-detection-and-pto-6}

Un paquete no confirmado con `packet_number <= largest_acked` se declara perdido cuando se cumple cualquiera de estos umbrales:

1. **Umbral de paquetes**: `largest_acked - packet.packet_number >= K_PACKET_THRESHOLD` (`3`).
2. **Umbral de tiempo**: el tiempo transcurrido desde `time_sent` es al menos `max((max(smoothed_rtt, latest_rtt) * 9) / 8, K_GRANULARITY_US)` (`K_GRANULARITY_US = 1_000` µs).

Tiempo de espera de sonda (PTO):

```text
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Al vencer el temporizador, `on_timer` incrementa `pto_count` (limitado a `MAX_PTO_BACKOFF = 8`), llama a `cc.on_pto(now)`, rearma el temporizador y devuelve `Maybe.Some(space)` para emitir paquetes de sonda. Confirmar recientemente un paquete que solicita ACK restablece `pto_count` a `0`.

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
        // Emitir paquetes de sonda en el espacio de números de paquete indicado.
    }
}
```

## Control de congestión (`CongestionCtrl`) {#congestion-control-congestionctrl}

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

`NewReno.new()`, `Cubic.new()` y `Bbr.new()` implementan todos `CongestionCtrl`; páselos como `&mut dyn CongestionCtrl` a los métodos de `LossDetection` y como un `&dyn CongestionCtrl` compartido a `AssemblyBudget.from_caps`.

### `NewReno` (§7) {#newreno-7}

Constantes en `core.net.quic.recovery.cc`: `MAX_DATAGRAM_SIZE = 1200`, `INITIAL_WINDOW_BYTES = 12000` (`10 * MAX_DATAGRAM_SIZE`), `MIN_WINDOW_BYTES = 2400` (`2 * MAX_DATAGRAM_SIZE`) y factor de reducción a la mitad por pérdida `1/2`. El arranque lento (*slow start*) suma `acked_bytes` mientras `cwnd < ssthresh`; la pérdida reduce `cwnd` a la mitad hasta el suelo `MIN_WINDOW_BYTES`, fija `ssthresh = cwnd` y entra en recuperación hasta que `exit_recovery_if_appropriate(acked_time_sent)` sale de ella; la prevención de congestión hace crecer `cwnd` en `max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)`. `NewReno.window_min_ok()` comprueba el invariante de suelo de RFC 9002 §7.2.

### `Cubic` (RFC 9438) y `Bbr` {#cubic-rfc-9438-and-bbr}

- **`Cubic`** implementa crecimiento cúbico de RFC 9438 con `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` y `CUBIC_FAST_CONV_FACTOR = 0.85`.
- **`Bbr`** implementa `Startup`, `Drain`, `ProbeBw(ProbeBwPhase)` (ciclo de 8 pasos: seis `Cruise(0..=5)`, un `Up`, un `Down`) y `ProbeRtt` (mantenido durante al menos `PROBE_RTT_DURATION = 200` ms) utilizando `BandwidthFilter` por ventana, `RttFilter` y contabilidad de pérdida por época de RTT del 2%. Consulte el estado mediante `phase()`, `estimated_bandwidth()` y `estimated_min_rtt()`.

## Control de ritmo (`core.net.quic.pacer`) y DPLPMTUD (`core.net.quic.path_mtu`) {#pacing-core-net-quic-pacer-and-dplpmtud-core-net-quic-pathmtu}

`Pacer` desacopla la elegibilidad de la ventana de congestión de la transmisión en ráfagas de paquetes:

```verum
// Todos los campos son privados y se accede a ellos mediante los métodos de `Pacer`.
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

- Construya con `Pacer.new(capacity_bytes)` o `Pacer.with_mss(mss_bytes)` (`capacity = 2 * mss_bytes`), configure la tasa mediante `set_rate(rate_bps)` (`0` = sin límite), compruebe la disponibilidad sin consumir mediante `check(bytes_requested, now)` y debite los bytes enviados mediante `on_packet_sent(bytes_sent, now)`.
- `PmtuTracker` (`core.net.quic.path_mtu`) implementa RFC 8899 DPLPMTUD (`BASE_PLPMTU = 1200`, `ETHERNET_PLPMTU = 1452`, `JUMBO_PLPMTU = 9000`, `MAX_PLPMTU = 65527`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`). Retiene un tamaño propuesto a través de dos sondas perdidas, pasa a `PmtuState.ErrorDown` en la tercera pérdida consecutiva y eleva `plpmtu()` cuando `on_probe_acked` tiene éxito. `PmtuTracker` es actualmente una máquina de estados independiente aún no conectada directamente en el bucle de envío de la conexión.

## `AckRanges` (§19.3.1) {#ackranges-19-3-1}

`core.net.quic.ack_ranges.AckRanges` rastrea números de paquete recibidos en intervalos cerrados fusionados estrictamente descendentes con brecha ≥ 2. `AckRanges.empty().insert_pn(pn)` inserta y fusiona números adyacentes (los duplicados son idempotentes); `contains(pn)`, `largest() -> Maybe<UInt64>` e `is_valid() -> Bool` inspeccionan el conjunto, y `PnSpace.build_ack_frame(delay)` construye la trama de red (devolviendo `Maybe.None` cuando está vacío).

## Véase también {#see-also}

- [Resumen de `core.net.quic`](/es/docs/stdlib/net/quic/) — mapa de módulos y estado de conformidad.
- [Tramas QUIC](/es/docs/stdlib/net/quic/frames) — disposición en red de tramas `ACK` y predicados que solicitan ACK.
- [Paquetes QUIC](/es/docs/stdlib/net/quic/packets) — truncamiento y recuperación de números de paquete.

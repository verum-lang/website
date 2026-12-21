---
sidebar_position: 6
title: Recuperación en QUIC (RFC 9002)
description: Detección de pérdidas, estimación de RTT, retroceso de PTO y los controladores de congestión NewReno, CUBIC y BBR.
locale: "es"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "562b54aa64236d7d"
slug: "/es/docs/stdlib/net/quic/recovery"
---

# Recuperación en QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa la disciplina de detección de pérdidas y
control de congestión de QUIC. Se divide en tres responsabilidades:

- **Detección de pérdidas** — determina qué paquetes enviados se han perdido.
- **Estimación de RTT** — RTT suavizado, varianza y RTT mínimo.
- **Control de congestión** — presupuesto de bytes disponibles y ritmo de envío (pacing).

La estructura de módulos refleja la especificación:

| Archivo | Especificación | Función |
|------|------|------|
| `recovery/pn_space.vr` | §2-§3 | Estado `PnSpace` por espacio, seguimiento de envíos y ACK |
| `recovery/rtt.vr` | §5.3 | Estimador de RTT con media exponencial ponderada |
| `recovery/loss_detection.vr` | §6 | Temporizador PTO y detección de paquetes perdidos |
| `recovery/cc/mod.vr` | §7 | Protocolo `CongestionCtrl` y constantes de ventana |
| `recovery/cc/new_reno.vr` | §7 | Algoritmo obligatorio según RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Controlador opcional |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Controlador opcional |

## Espacio de números de paquete {#packet-number-space}

Cada espacio de números de paquete (`PnSpaceKind.Initial`,
`PnSpaceKind.Handshake`, `PnSpaceKind.Application`) mantiene un seguimiento
independiente de números de paquete y ACK en `PnSpace`
(`core.net.quic.recovery.pn_space`):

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

`PnSpace.next_packet_number()` asigna números de paquete estrictamente
crecientes y comprueba `pn_monotonic_ok()` (`next_pn > largest_acked_sent`).
El teorema V4 ([`v4_pn_monotonic_theorem`](#references)) verifica que
incrementar `next_pn` preserva la monotonía estricta en cada espacio.

Cuando concluye una etapa del apretón de manos (Initial → Handshake,
Handshake → Application), `LossDetection.on_keys_discarded(kind)` invoca
`PnSpace.discard()` — estableciendo `discarded = true`, vaciando
`sent_packets`, reiniciando `ack_ranges` a `AckRanges.empty()` y limpiando el
estado del temporizador del espacio — mientras la máquina de estados de la
conexión descarta las claves de protección de paquetes correspondientes.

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

Estado inicial (`RttEstimator.new()`): `smoothed_us = 333_000` (333 ms) y
`rttvar_us = 166_500` (166,5 ms). La primera llamada a
`on_rtt_sample(latest_us, ack_delay_us)` asigna `smoothed_us = latest_us`,
`rttvar_us = latest_us >> 1` y `min_rtt_us = latest_us`. Las muestras
posteriores actualizan `min_rtt_us` y aplican la EWMA estándar:

```
adjusted = if latest >= min_rtt + ack_delay then latest - ack_delay else latest
rttvar   = 3/4 * rttvar   + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

Los selectores `smoothed()`, `rttvar()`, `min_rtt()` y `latest()` convierten
los campos en microsegundos a `Duration`; `has_first_sample()` indica si ya se
registró alguna muestra. Véase [`rtt_ewma_progression`](#references).

## Detección de pérdidas (§6) {#loss-detection-6}

Dos señales marcan como perdido un paquete no confirmado con
`packet_number <= largest_acked`:

1. **Umbral de paquetes:** `largest_acked - packet.packet_number >=
   K_PACKET_THRESHOLD` (`K_PACKET_THRESHOLD = 3`).
2. **Umbral de tiempo:** el tiempo transcurrido desde `packet.time_sent` es al
   menos `max((max(smoothed_rtt, latest_rtt) * K_TIME_THRESHOLD_NUM) /
   K_TIME_THRESHOLD_DEN, K_GRANULARITY_US)` con `K_TIME_THRESHOLD_NUM = 9`,
   `K_TIME_THRESHOLD_DEN = 8` y `K_GRANULARITY_US = 1_000` (1 ms).

El PTO (Probe Timeout) se dispara cuando no llega ningún ACK dentro de la
ventana de RTT esperada:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, K_GRANULARITY_US) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Al vencer el temporizador, `on_timer` incrementa `pto_count` (con tope en
`MAX_PTO_BACKOFF = 8`), notifica al controlador de congestión mediante
`cc.on_pto(now)`, rearma el temporizador y devuelve `Maybe.Some(kind)` para el
espacio que debe emitir paquetes de sondeo (como una trama `PING`). Cualquier
ACK que confirme por primera vez un paquete que solicita ACK restablece
`pto_count = 0`.

API (los invocadores externos construyen listas de rangos ACK con
`AckRanges.empty().insert_pn(...)` y pasan `ranges.as_list()` a
`on_ack_received`; los campos de `SentPacketInfo` son privados en
`core.net.quic.recovery.pn_space`, y `core.net.quic` invoca `on_packet_sent`
mediante `SentPacketInfo.from_sent_frames`):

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
    // send probe packet(s) in `space`
}
```

Véanse [`loss_detection_surface`](#references) y
[`loss_detection_pto`](#references).

## Protocolo de control de congestión {#congestion-control-protocol}

Las tres implementaciones satisfacen el protocolo `CongestionCtrl` en
`core.net.quic.recovery.cc`:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // bytes-available budget
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/sec; 0 = unlimited
};
```

`core.net.quic.connection_sm` instancia `NewReno` por defecto. `NewReno.new()`,
`Cubic.new()` y `Bbr.new()` implementan todos `CongestionCtrl` y pueden pasarse
directamente como `&mut dyn CongestionCtrl` a `LossDetection` y
`AssemblyBudget.from_caps`.

### NewReno (§7) {#newreno-7}

Constantes en `core.net.quic.recovery.cc`:

```
MAX_DATAGRAM_SIZE         = 1200
INITIAL_WINDOW_BYTES      = 10 * MAX_DATAGRAM_SIZE = 12000
MIN_WINDOW_BYTES          = 2 * MAX_DATAGRAM_SIZE  = 2400
LOSS_REDUCTION_FACTOR_NUM = 1
LOSS_REDUCTION_FACTOR_DEN = 2
```

Estados: **arranque lento (slow start)** incrementa `cwnd += acked_bytes` en
cada ACK mientras `cwnd < ssthresh`. Una pérdida de paquetes reduce `cwnd` a
la mitad con un mínimo de `MIN_WINDOW_BYTES`, fija `ssthresh = cwnd` y entra
en **recuperación** (ignorando recortes repetidos hasta que el bucle externo
de recuperación invoque `exit_recovery_if_appropriate(acked_time_sent)`). Al
salir de recuperación, la **evitación de congestión** incrementa `cwnd` en
`max(1, MAX_DATAGRAM_SIZE * acked_bytes / cwnd)` por cada ACK. `on_pto` no
modifica `cwnd`; la congestión persistente pasa por `on_packets_lost`.

`NewReno.window_min_ok()` comprueba `cwnd >= MIN_WINDOW_BYTES`. El teorema V5
([`v5_newreno_window_theorem`](#references)) verifica que
`cwnd >= MIN_WINDOW_BYTES` se mantiene en la construcción y al dividir a la
mitad. Los KAT de trazas ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) ejercitan los escenarios del Apéndice
A de RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

`Cubic` (`core.net.quic.recovery.cc.cubic`) implementa la función cúbica de
crecimiento con `CUBIC_C = 0.4`, `CUBIC_BETA = 0.7` y el factor de
convergencia rápida `CUBIC_FAST_CONV_FACTOR = 0.85`:
`W_cubic(t) = C*(t-K)^3 + W_max`, donde `K = cbrt(W_max * (1 - β) / C)`.
Véanse [`cubic_surface`](#references), [`cubic_typecheck`](#references) y
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

`Bbr` (`core.net.quic.recovery.cc.bbr`) implementa una máquina de estados
`Startup` / `Drain` / `ProbeBw(ProbeBwPhase)` / `ProbeRtt` dirigida por
estimaciones con ventana de tasa de entrega (`BandwidthFilter`) y RTT mínimo
(`RttFilter`), además de contabilidad de pérdidas por época de RTT
(`LOSS_THRESH_NUM / LOSS_THRESH_DEN = 2%`) que limita `inflight_hi`. Véanse
[`bbr_state_machine`](#references), [`bbr_surface`](#references) y
[`bbr_typecheck`](#references).

`Bbr.phase()` devuelve una instantánea propia de `BbrPhase`;
`estimated_bandwidth()` y `estimated_min_rtt()` exponen los valores actuales de
los filtros. Durante `ProbeBw`, el ciclo de ganancia de 8 pasos recorre seis
posiciones `Cruise(0..=5)`, una posición `Up` y una posición `Down`. Cuando el
sondeo de ancho de banda entra en `ProbeRtt`, el controlador mantiene esa fase
durante al menos 200 milisegundos (`PROBE_RTT_DURATION`). Un acuse recibido al
cumplirse o superarse ese intervalo vuelve a `ProbeBw(ProbeBwPhase.Cruise(0))`.

Un `PmtuTracker` independiente en `core.net.quic.path_mtu` implementa RFC 8899
DPLPMTUD (`BASE_PLPMTU = 1200`, `MAX_PROBES = 3`, `RAISE_TIMER_SECS = 600`).
Conserva el tamaño de datagrama propuesto a lo largo de dos pérdidas de sondeo
y pasa a `PmtuState.ErrorDown` en la tercera pérdida; confirmar el sondeo antes
de ese límite eleva la `plpmtu()` confirmada. `PmtuTracker` es una máquina de
estados independiente que aún no está conectada directamente a la bomba de
envío de la conexión.

## Regulador de ritmo / Pacer (§7.7) {#pacer-7-7}

`core.net.quic.pacer` (reexportado por `core.net.quic`) ofrece un limitador de
tasa tipo cubeta de fichas (token bucket) que separa «cwnd lo permite» de
«enviar ahora mismo» para evitar colas por ráfagas en el cuello de botella.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // burst ceiling and initial tokens
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

Métodos (observe el orden de argumentos — bytes primero y luego `Instant`;
`check` no consume fichas y `on_packet_sent` las descuenta):

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer       // starts full, rate 0 (unbounded)
Pacer.with_mss(mss_bytes: UInt64) -> Pacer       // capacity = 2 * mss_bytes
pacer.set_rate(rate_bps: UInt64)
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
pacer.on_packet_sent(bytes_sent: UInt64, now: Instant)
pacer.tokens() -> UInt64
pacer.rate_bps() -> UInt64
```

Véanse [`pacer_surface`](#references) y
[`pacer_refill_progression`](#references).

## Rangos ACK (§19.3.1) {#ack-ranges-19-3-1}

`core.net.quic.ack_ranges` proporciona `AckRanges`. `AckRanges.empty()` crea
un conjunto vacío de números de paquete. La operación consumidora
`insert_pn(pn)` mantiene los rangos en orden descendente y fusiona entradas
adyacentes. Insertar un duplicado preserva el conjunto. Por ejemplo, insertar
9, 5, 6, 4 y 5 produce los intervalos cerrados `[9, 9]` y `[4, 6]`.

`contains(pn)` comprueba pertenencia, `largest()` devuelve `Maybe<UInt64>` e
`is_valid()` verifica el orden de extremos, el orden estrictamente descendente
de los intervalos y la separación mínima de 2 entre vecinos.
`PnSpace.build_ack_frame(delay)` toma una instantánea de los intervalos
recibidos para transmitirlos; un conjunto vacío devuelve `Maybe.None`.
[RFC 9000 §19.3.1](https://www.rfc-editor.org/rfc/rfc9000.html#section-19.3.1)

## Referencias {#references}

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

---
sidebar_position: 6
title: Recuperación en QUIC (RFC 9002)
description: Detección de pérdidas, estimación de RTT, retroceso de PTO y los controladores de congestión NewReno, CUBIC y BBR.
locale: "es"
canonicalId: "stdlib/net/quic/recovery"
canonicalSha256: "46a141128593e827"
slug: "/es/docs/stdlib/net/quic/recovery"
---

# Recuperación en QUIC — RFC 9002 {#quic-recovery-rfc-9002}

`core.net.quic.recovery` implementa la disciplina de detección de pérdidas y
control de congestión de QUIC. Se divide en tres responsabilidades:

- **Detección de pérdidas** — decidir qué paquetes enviados se consideran perdidos.
- **Estimación de RTT** — RTT suavizado + varianza + RTT mínimo.
- **Control de congestión** — presupuesto de bytes disponibles y regulación de ritmo.

La estructura de módulos refleja la especificación:

| Archivo | Espec. | Rol |
|---------|--------|-----|
| `recovery/pn_space.vr` | §2-§3 | Estado de PN por espacio, conjunto disponible |
| `recovery/rtt.vr` | §5.3 | Estimador de RTT ponderado exponencialmente |
| `recovery/loss_detection.vr` | §6 | Temporizador PTO + detección de paquetes perdidos |
| `recovery/cc/mod.vr` | §7 | Protocolo `CongestionCtrl` |
| `recovery/cc/new_reno.vr` | §7 | Algoritmo obligatorio del RFC 9002 |
| `recovery/cc/cubic.vr` | RFC 9438 | Controlador opcional |
| `recovery/cc/bbr.vr` | draft-ietf-ccwg-bbr | Controlador opcional |

## Espacio de números de paquete {#packet-number-space}

Cada espacio de PN (Initial, Handshake, Application) ejecuta un estado
independiente de detección de pérdidas + control de congestión:

```verum
public type PnSpaceState is {
    largest_acked: Maybe<UInt64>,
    sent_packets:  Map<UInt64, SentPacketInfo>,
    ack_ranges:    AckRanges,
    next_pn:       UInt64,
    keys:          Maybe<AeadKeys>,
    discarded:     Bool,
};
```

El teorema V4 ([`v4_pn_monotonic_theorem`](#references)) demuestra
`next_pn > largest_acked` y que el avance de uno en uno es estricto por
espacio.

Cuando termina una etapa (Initial → Handshake en ServerHello, Handshake →
Application en Finished / HANDSHAKE_DONE), el espacio anterior se *descarta*:
sus claves se ponen a cero, su mapa de paquetes pendientes se descarta y los
paquetes posteriores con su PN se ignoran silenciosamente.

## Estimador de RTT (§5.3) {#rtt-estimator-5-3}

```verum
public type RttEstimator is {
    latest_us:     UInt64,
    smoothed_us:   UInt64,
    rttvar_us:     UInt64,
    min_rtt_us:    UInt64,
    has_sample:    Bool,
};
```

Estado inicial (`kInitialRtt`): smoothed = 333 ms, rttvar = 166 ms. La primera
muestra sobrescribe ambos directamente. Las muestras posteriores aplican el
EWMA estándar:

```
rttvar   = 3/4 * rttvar  + 1/4 * |smoothed - adjusted|
smoothed = 7/8 * smoothed + 1/8 * adjusted
```

donde `adjusted = max(min_rtt, latest - ack_delay)`. Véase
[`rtt_ewma_progression`](#references).

## Detección de pérdidas (§6) {#loss-detection-6}

Dos señales marcan un paquete como perdido:

1. **Umbral:** se ha confirmado con ACK un paquete más reciente con
   PN ≥ `pkt.pn + kPacketThreshold` (`kPacketThreshold = 3` por defecto).
2. **Umbral temporal:** `now - pkt.time_sent > max(kTimeThreshold *
   max(smoothed_rtt, latest_rtt), kGranularity)` con
   `kTimeThreshold = 9/8`.

PTO (Probe Timeout) se dispara cuando no ha llegado ningún ACK en la ventana
de RTT esperada:

```
pto_timeout  = smoothed_rtt + max(4 * rttvar, kGranularity) + max_ack_delay
pto_deadline = time_of_last_ack_eliciting + pto_timeout * 2^pto_count
```

Al dispararse, el emisor envía uno o dos paquetes de sondeo (al menos una
trama `PING` para provocar un ACK), incrementa `pto_count` y vuelve a armar el
temporizador. Ante cualquier recepción de ACK, `pto_count = 0`.

API:

```verum
mount core.net.quic.recovery.loss_detection.{LossDetection};
mount core.net.quic.recovery.pn_space.{SentPacketInfo};

let mut ld = LossDetection.new();
ld.on_packet_sent(PnSpace.Application, pn, SentPacketInfo { ... });
let processed = ld.on_ack_received(PnSpace.Application, &ack_frame)?;
if let Some(probe) = ld.on_timer(now) {
    // enviar paquetes de sondeo
}
```

Véanse [`loss_detection_surface`](#references) y
[`loss_detection_pto`](#references).

## Protocolo de control de congestión {#congestion-control-protocol}

Las tres implementaciones satisfacen una interfaz común:

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32,
                       rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;          // presupuesto de bytes disponibles
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;     // bytes/seg
    fn bytes_in_flight(&self) -> UInt32;
};
```

La selección se realiza mediante `QuicConfig.with_new_reno()` / `with_cubic()`
/ `with_bbr()`; NewReno es el predeterminado.

### NewReno (§7) {#newreno-7}

Constantes:

```
MAX_DATAGRAM_SIZE    = 1200
kInitialWindow       = 10 * MAX_DATAGRAM_SIZE = 12000
kMinimumWindow       = 2 * MAX_DATAGRAM_SIZE = 2400
kLossReductionFactor = 0.5
```

Estados: el **arranque lento** (slow start) aumenta `cwnd += acked_bytes` por
cada ACK hasta la primera pérdida o PTO; luego pasa a **evitación de
congestión** con `cwnd += acked_bytes * max_datagram_size / cwnd`. Una pérdida
en cualquier estado reduce `cwnd` a la mitad con un suelo de `kMinimumWindow`.

El teorema V5 ([`v5_newreno_window_theorem`](#references)) demuestra que
`cwnd ≥ kMinimumWindow` se cumple en todas las transiciones de estado. Los KAT
de traza ([`new_reno_state_machine`](#references),
[`rfc9002_newreno_traces`](#references)) reproducen byte a byte los escenarios
del Apéndice A del RFC 9002.

### CUBIC (RFC 9438) {#cubic-rfc-9438}

Función de crecimiento cúbica con β = 0.7. `W_cubic(t) = C*(t-K)^3 + W_max`
donde `K = cbrt(W_max * (1-β) / C)` y `C = 0.4`. Véanse
[`cubic_surface`](#references), [`cubic_typecheck`](#references),
[`rfc9438_cubic_traces`](#references).

### BBRv2 (draft-ietf-ccwg-bbr) {#bbrv2-draft-ietf-ccwg-bbr}

Máquina de estados Probe-BW / Probe-RTT / Startup guiada por mediciones de
tasa de entrega. Véanse [`bbr_state_machine`](#references),
[`bbr_surface`](#references), [`bbr_typecheck`](#references).

`Bbr.phase()` devuelve una instantánea en propiedad. Durante `ProbeBw`, el
ciclo de ganancia recorre seis posiciones de crucero, una posición ascendente y
una posición descendente. Cuando el sondeo de ancho de banda entra en
`ProbeRtt`, el controlador mantiene esa fase durante al menos 200 milisegundos.
Un acuse de recibo en ese intervalo o después lo devuelve a la primera
posición de crucero.

Un `PmtuTracker` separado conserva el tamaño de datagrama propuesto a lo largo
de dos pérdidas. La tercera pérdida finaliza la búsqueda. Una confirmación
mediante ACK del sondeo pendiente antes de ese límite eleva la MTU de ruta
confirmada.

## Regulador de ritmo (Pacer) (§7.7) {#pacer-7-7}

Un limitador de tasa por cubo de tokens desacopla «cwnd lo permite» de «enviar
ahora mismo». Evita la formación de colas por ráfagas en el cuello de botella.

```verum
public type Pacer is {
    rate_bps:    UInt64,
    tokens:      UInt64,
    capacity:    UInt64,        // techo de ráfaga y tokens iniciales
    last_refill: Instant,
};

public type PacerDecision is Send | NotYet(Duration);
```

La superficie y el ORDEN de argumentos — bytes primero y luego el instante. No
existe `next_send`:

```text
Pacer.new(capacity_bytes: UInt64) -> Pacer      // comienza lleno, tasa 0
pacer.check(bytes_requested: UInt64, now: Instant) -> PacerDecision
```

Véanse [`pacer_surface`](#references) y
[`pacer_refill_progression`](#references).

## Rangos ACK (§19.3.1) {#ack-ranges-19-3-1}

`AckRanges.empty()` crea un conjunto vacío de números de paquete. La operación
consumidora `insert_pn(pn)` mantiene los rangos en orden descendente y
fusiona entradas adyacentes. Insertar un duplicado preserva el conjunto. Por
ejemplo, insertar 9, 5, 6, 4 y 5 produce los intervalos cerrados [9, 9] y
[4, 6].

`contains(pn)` comprueba la pertenencia. `is_valid()` verifica el orden de los
extremos, el orden descendente de los intervalos y la brecha entre vecinos.
`PnSpace.build_ack_frame(delay)` toma una instantánea de los intervalos
recibidos para transmitirla. Un conjunto vacío produce `Maybe.None`.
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

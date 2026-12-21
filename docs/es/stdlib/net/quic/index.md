---
sidebar_position: 1
title: core.net.quic — transporte QUIC v1
description: Implementación pura en Verum de RFC 9000 / 9001 / 9002 con invariantes con tipos de refinamiento y arquitectura de bomba con concurrencia estructurada.
locale: "es"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "a99d31014f2a664f"
slug: "/es/docs/stdlib/net/quic"
---

# `core.net.quic` — transporte QUIC v1 {#core-net-quic-quic-v1-transport}

Una implementación pura en Verum de la versión 1 de QUIC que cubre las
especificaciones de transporte, criptografía y recuperación:

| Espec. | Título | Alcance |
|--------|--------|---------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Entramado de paquetes, flujos, control de flujo, validación de rutas, rotación de CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Protección de paquetes Initial / Handshake / 1-RTT, actualización de claves |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Contabilidad de paquetes que generan ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Consumido por `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Constantes de `version.vr` y manejo de GREASE |

La pila es autónoma: sin dependencia de C, sin vías de escape mediante
intrínsecos. `core.net.quic.transport` abstrae sobre un socket UDP y
`core.net.quic.connection_sm` conduce la máquina de estados por conexión a
través de actores con ámbito `nursery` para que TX, RX y el temporizador de
detección de pérdidas no puedan sobrevivir a la conexión (regla de concurrencia
estructurada de Verum, espec. §4.4).

## Mapa de módulos {#module-map}

El módulo está organizado por límites de sección del RFC. Cada módulo tiene un
[presupuesto de invariantes](#refinement-contracts): cuando el sistema de tipos
puede expresar una propiedad de seguridad, lo hace mediante refinamiento; estas
columnas son los punteros compilados de descarga de `verum verify`.

| Responsabilidad | Módulo | Tipos clave |
|-----------------|--------|-------------|
| Versionado | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| IDs de conexión | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Conjunto de CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, cableado NEW/RETIRE |
| Capa de paquetes | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Códec de tramas | `core.net.quic.frame` | `Frame` (27 variantes), `decode_frame`, `encode_frame` |
| Rangos ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — no superpuestos, descendentes |
| Parámetros de transporte | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Criptografía | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, protección de cabecera, etiqueta de integridad de Retry |
| Validación de rutas | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, antiamplificación |
| Planificación de rutas | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Máquina de estados de flujo | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| SM de conexión | `core.net.quic.connection_sm` | Fases tipadas (`Initial → Handshake → OneRtt → Closing`) |
| Reinicio sin estado | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Pérdida y recuperación | `core.net.quic.recovery` | `LossDetector`, muestreo de RTT, planificación de PTO |
| Control de congestión | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Protocolo `CongestionCtrl` + tres algoritmos concretos |
| Actualización de claves (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, límites de confidencialidad/integridad |
| Regulador de ritmo (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` por cubo de tokens, `PacerDecision` |
| Temporizador de inactividad (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Tokens de dirección (§8.1.3) | `core.net.quic.address_token` | `Token` opaco, sellado con AES-GCM |
| Transporte / bomba UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Fachada de alto nivel | `core.net.quic.api` | `QuicClient`, `QuicServer`, constructores orientados al usuario |
| Observabilidad | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Contadores, formato de exposición |

`WeightedScheduler.next_path(&paths)` devuelve un `Maybe<PathId>`. Elige la
ruta elegible con la menor proporción entre selecciones previas y peso. Los
empates siguen el orden de las rutas. Un planificador compartido contabiliza
cada selección antes de que la siguiente llamada elija una ruta. Las rutas
retiradas y las rutas con peso cero se omiten. Un conjunto vacío de rutas
elegibles devuelve `Maybe.None`.

## Arquitectura {#architecture}

Por conexión, QUIC ejecuta tres responsabilidades concurrentes. La bomba pura
en Verum las modela como actores cooperativos dentro de un único ámbito
`nursery`: nada más puede sobrevivir legalmente a la conexión, que es lo que
hace prosperar la demostración de concurrencia estructurada.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌───────────────────────────┐                            │
│                    │ temporizador det. pérdida │◀─── callbacks PTO / OnAck  │
│                    └────────────┬──────────────┘                            │
│                                 │                                           │
│                                 ▼                                           │
│   escritura app ─▶ ┌─────────────────┐   ritmo    ┌───────────────┐         │
│                    │  TX: bomba      │───────────▶│ UdpTransport  │         │
│                    │  ┌─ coalesce ───│            │ .send(dgram)  │         │
│                    │  ├─ prot. cab.  │            └───────────────┘         │
│                    │  ├─ sello AEAD  │                                      │
│                    │  └─ build_packet│            ┌───────────────┐         │
│                    └─────────────────┘            │ UdpTransport  │         │
│                                                   │ .recv()       │         │
│                                                   └───────┬───────┘         │
│                                                           │                 │
│                    ┌─────────────────┐                    │                 │
│   lectura app ◀─── │  RX: bomba      │◀─── datagrama ─────┘                 │
│                    │  ┌─ abrir cab.  │                                      │
│                    │  ├─ abrir AEAD  │                                      │
│                    │  ├─ decod. trama│                                      │
│                    │  └─ desp. SM    │                                      │
│                    └────────┬────────┘                                      │
│                             │                                               │
│                             ▼                                               │
│         SM de conexión (tipada) ─▶ FC de flujo ─▶ {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Tres compromisos de diseño dan forma a cada capa:

1. **Invariantes con tipos de refinamiento** siempre que sean verificables a
   máquina (§4.6 rangos ACK, §8.1.3 antiamplificación, §5.1.1 tope de CID
   activos, RFC 9002 §7.2 suelo de cwnd). Las violaciones fallan en el
   constructor, no en el par.
2. **Transiciones de fase tipadas** (`Initial → Handshake → OneRtt → Closing`)
   codificadas como el parámetro de tipo de la máquina de estados de conexión:
   el compilador prohíbe enviar tramas 1-RTT antes de que finalice el handshake.
3. **Sin estado mutable compartido fuera de un único `nursery`**. La cola TX,
   el despachador RX y el temporizador de detección de pérdidas son hermanos en
   el ámbito de la conexión; la cancelación de la conexión cancela los tres
   atómicamente.

### Recepción de flujos y rotación de IDs de conexión {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` devuelve el prefijo contiguo que comienza en el siguiente
byte sin leer y un indicador que señala si alcanzó el tamaño final. Una brecha
deja los bytes posteriores en búfer. Los fragmentos solapados y repetidos
entregan cada byte una sola vez, incluso cuando un fragmento nuevo une dos
secuencias en búfer.

`CidPool.on_new_connection_id(...)` comprueba el límite activo después de
contabilizar los retiros propuestos. Una admisión exitosa devuelve las
secuencias que deben retirarse. Una admisión rechazada preserva los ID activos
y la marca de agua de retiro.

## Contratos de refinamiento {#refinement-contracts}

Diez invariantes (V1–V10) sustentan la garantía de corrección del protocolo
QUIC: exclusión mutua de versiones, cota de longitud del ID de conexión,
monotonicidad de rangos ACK, monotonicidad de números de paquete, suelo de
ventana NewReno, tope de CID activos, relación de antiamplificación, validez y
cotas de la dirección del par en parámetros de transporte y validación de
cadenas X.509. Cada uno está codificado en los tipos y descargado por
`verum verify`:

| # | Invariante | Módulo | Archivo de teorema |
|---|------------|--------|--------------------|
| V1 | Constantes de versión mutuamente excluyentes | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` sin solapamientos, estrictamente descendente, brecha ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (monotonicidad de PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` antes de validar la ruta | `path` | `v7_anti_amp_theorem.vr` |
| V8 | Parámetro de transporte peer_addr válido (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Cotas de parámetros de transporte (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Temporizador de inactividad monótono | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Ejecute `verum audit --framework-axioms` sobre un proyecto que importe
transitivamente `core.net.quic` para ver la frontera de confianza completa de
estas demostraciones; en esa auditoría aparecen todas las citas externas de
cada teorema (números de RFC, demostradores de teoremas consultados).

## Uso de la fachada de alto nivel {#using-the-high-level-facade}

`core.net.quic.api` exporta los constructores de opciones de extremo y los
tipos de manejador de flujo `QuicApiStream`, `QuicSendStream` y
`QuicRecvStream`. `QuicApiStream.into_halves()` preserva el ID del flujo en
ambas mitades.

Ambos constructores de opciones exponen `transport_params()`, una vista de solo
lectura de los límites de recepción que anuncia el extremo local. Un cliente
anuncia una ventana de conexión de 1 MiB y un servidor anuncia 10 MiB. Los
parámetros autenticados del par establecen el crédito inicial del emisor.

La fachada de cliente informa `QuicClientError.Handshake` tras una resolución
de nombres exitosa. La fachada de servidor informa `QuicServerError.Bind`.
Para codificar el anuncio local, véase
[Parámetros de transporte QUIC](/es/docs/stdlib/net/quic/transport-params).

En la capa UDP, `RealUdpTransport.bind` enlaza una dirección de socket y
`local_addr()` devuelve el puerto asignado, incluso cuando el llamador
solicitó el puerto cero. Cada `recv()` exitoso devuelve un datagrama completo.
Use `bytes()`, `peer_address()` y `ecn()` sobre el resultado. Un datagrama
por encima de `max_datagram_size()` produce `TransportError.TooLarge`. Llamar
a `close()` consume el extremo y libera su puerto.

`ServerListener.bind` comparte un único extremo UDP enlazado entre sus
conexiones. Llame a `receive_one().await` para procesar un datagrama. Un
Initial de cliente autenticado crea una conexión cuando hay capacidad
disponible. Su ACK proviene del puerto enlazado del oyente. Los Initial
retransmitidos del mismo par pueden dirigirse tanto a su ID de destino
original como al ID del servidor mientras el handshake esté en curso.
`accept().await` espera a que TLS verifique Finished. Liberar la última sesión
puede informar un error de destrucción para una credencial TLS en caja después
de que el puerto UDP haya sido liberado.

## Descenso a la máquina de estados de conexión {#dropping-down-to-the-connection-sm}

La máquina de estados tipada en `core.net.quic.connection_sm` es el punto de
entrada cuando debajo de QUIC se sitúa un transporte personalizado (como una
capa de datagramas distinta de UDP o la `SimNetwork` en memoria).
`QuicConnectionSm<S>` codifica la fase del handshake en su parámetro de tipo —
comenzando en `QuicConnectionSm<Initial>` y consumiendo el estado anterior en
cada transición mediante `promote_to_handshake` (`QuicConnectionSm<Handshake>`),
`promote_to_app` (`QuicConnectionSm<OneRtt>`), `close`
(`QuicConnectionSm<Closing>`) y `recv_peer_close`
(`QuicConnectionSm<Draining>`). Dado que cada transición devuelve un tipo
distinto, el compilador exige estáticamente la progresión del handshake en lugar
de comprobar un indicador booleano mutable en un bucle.

Un bucle de eventos que toma prestado un `HandshakeDriver` suministra los bytes
TLS recibidos mediante `driver.receive_crypto_chunk(chunk)`, construyendo cada
fragmento con `CryptoChunk.new(space, offset, bytes)` desde
`core.net.quic.connection_sm.dispatch`. Cada espacio de números de paquete
mantiene desplazamientos en bytes independientes; el controlador almacena en
búfer los mensajes TLS incompletos, espera el mensaje `Finished` del par en el
espacio `Handshake` y expone el resultado verificado mediante
`driver.completion()` mientras el controlador permanezca vivo.

| Paso del bucle de eventos | Punto de entrada |
|---|---|
| Analizar un paquete entrante | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drenar tramas salientes | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Comprobar finalización del handshake | `HandshakeDriver.handshake_complete() -> Bool`, luego `promote_to_app` |
| Avanzar temporizadores de ruta | `path_control.on_timer(pm, now) -> TimerOutcome` |

`SimNetwork` proporciona un inyector determinista de pérdida de paquetes en
memoria para pruebas unitarias de la SM bajo patrones de pérdida arbitrarios
(`vcs/specs/L2-standard/net/quic/` — cada punto de conformidad con el RFC
tiene un escenario impulsado por SimNetwork).

## Control de congestión {#congestion-control}

Tres algoritmos se distribuyen bajo el mismo protocolo `CongestionCtrl`:

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — el controlador de
  referencia del RFC 9002. Opción predeterminada para pruebas de conformidad.
  El invariante V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) se verifica a máquina en
  cada actualización de ventana.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — implementación del RFC 9438,
  coincide con el algoritmo desplegado en BSD/Linux. La función de ventana de
  crecimiento cúbico está refinada para que la recta tangente se evalúe
  únicamente en aritmética de punto fijo.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — fases de BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) con filtros de ancho de banda / min-RTT.

Intercambie controladores construyendo la SM de conexión con una implementación
distinta de `CongestionCtrl`: la SM es genérica respecto a ella.

## Observabilidad {#observability}

Las aplicaciones rellenan `QuicStats` con las mediciones que recogen. Use
`set_counter` para totales acumulados y `set_gauge` para muestras como el RTT
suavizado. Ambas operaciones toman un nombre de métrica tipado de
`core.net.quic.stats`. Una instantánea nueva comienza en cero.

`EndpointStats.merge_connection` suma los contadores de las instantáneas que
se le suministran. Para cada medidor (gauge) conserva la lectura distinta de
cero más reciente. Por lo tanto, fusionar dos veces la misma instantánea
acumulada cuenta sus totales dos veces. Los contadores de extremo y el medidor
de conexiones activas se registran por separado.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Las muestras del extremo no llevan etiqueta de conexión. Las muestras agregadas
de conexión usan `conn="aggregate"`.

## Infraestructura de pruebas {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — reemplazo UDP determinista en memoria
  con tasa de pérdida configurable, ventana de reordenamiento y distribución de
  retardo.
- Las pruebas de respuesta conocida del RFC 9001 §A.1–§A.5 (secretos Initial,
  etiqueta de integridad de Retry, máscaras de protección de cabecera para
  AES-128 y ChaCha20) residen todas en
  `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Ida y vuelta (round-trip) de codificación de enteros de longitud variable
  del RFC 9000 §A.1 — véase
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Véase también {#see-also}

- [`core.net.h3`](/es/docs/stdlib/net/http3/) — HTTP/3 + QPACK se apoya sobre esto.
- [`core.net.tls13`](/es/docs/stdlib/net/tls/) — controlador de handshake TLS 1.3 que `connection_sm` consume mediante la ruta de tramas CRYPTO.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — grupos de conexiones, comprobaciones de salud y disyuntores (circuit breakers) se apoyan sobre esto (agnósticos del transporte).

## Páginas en profundidad {#deep-dive-pages}

El mapa anterior ofrece la superficie; las páginas dedicadas a continuación
cubren cada subsistema con la disposición exacta a nivel de bytes en el cable,
contratos de refinamiento y referencias a archivos KAT:

- [Tramas (RFC 9000 §19)](/es/docs/stdlib/net/quic/frames) — los 20 tipos de
  tramas + DATAGRAM, clases de tamaño varint, clasificación entre generación de
  ACK y sondeo.
- [Paquetes (RFC 9000 §17)](/es/docs/stdlib/net/quic/packets) — cabecera larga
  Initial / Handshake / 0-RTT / Retry, cabecera corta 1-RTT, negociación de
  versiones.
- [Criptografía (RFC 9001)](/es/docs/stdlib/net/quic/crypto) — secretos
  Initial, protección de cabecera (AES-ECB + ChaCha20), etiqueta de integridad
  de Retry.
- [Parámetros de transporte (RFC 9000 §18)](/es/docs/stdlib/net/quic/transport-params)
  — los 19 parámetros en el cable, teorema de cotas V9, disciplina de
  codificación y decodificación.
- [Recuperación (RFC 9002)](/es/docs/stdlib/net/quic/recovery) — detección de
  pérdidas, estimador de RTT, retroceso de PTO, NewReno / CUBIC / BBR.

## Estado {#status}

Todos los módulos enumerados en el mapa cuentan con implementaciones en Verum
puro, mientras que la cobertura de conformidad varía según el submódulo
(`stable`, `partial`, `regression-only` o `unverified` en el inventario de
conformidad). Una fila `unverified` no tiene ningún resultado de conformidad
registrado y no es ni aprobada ni fallida. Inspeccione directamente las filas
de módulos en `core-tests/INVENTORY.md`:

```bash
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

Los archivos de teoremas de refinamiento para las obligaciones V1–V10 se
distribuyen en tres directorios de conformidad bajo `vcs/specs/L2-standard/`:

- `net/quic/` — `v3`, `v4`, `v5`, `v6`, `v7`, `v9`
- `net/tls13/` — `v1`, `v2`, `v8`
- `security/x509/` — `v10`

`SimNetwork` proporciona reproducción determinista para pruebas de integración,
y `core.net.quic.transport.batch_io` expone `recvmmsg` y `sendmmsg` en Linux.
CUBIC y BBR siguen RFC 9438 y `draft-ietf-ccwg-bbr`.

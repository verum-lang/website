---
sidebar_position: 1
title: core.net.quic — transporte QUIC v1
description: Implementación en Verum puro de RFC 9000, RFC 9001 y RFC 9002 con fases de conexión tipadas, bombas UDP conscientes de cancelación y control de congestión acoplable.
status: partial
status_detail: "Los módulos de versión, identificador de conexión y errores son estables bajo el intérprete; la suite paraguas de QUIC junto con ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} y connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} cuentan con cobertura parcial, mientras que connection_sm.aead permanece sin verificar."
locale: "es"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/es/docs/stdlib/net/quic"
---

# `core.net.quic` — transporte QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` es la pila de transporte QUIC versión 1 en Verum puro (**Anillo 5 — dominio** en `core/rings.toml`), construida sin dependencias de bibliotecas QUIC externas en C. Combina una fachada asíncrona de alto nivel (`QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig`) con un motor modular de protocolo *sans-I/O* (`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`, `transport`).

## Elegir una capa de QUIC {#choosing-a-quic-layer}

| Necesidad | Módulo(s) | Tipos principales y puntos de entrada |
| --- | --- | --- |
| Conexiones y flujos QUIC asíncronos de cliente/servidor de alto nivel | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Análisis de paquetes *sans-I/O*, códec de tramas de 24 variantes y parámetros de transporte | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Máquina de estados de conexión tipada, ensamblado de flujos y bomba UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Detección de pérdidas, estimación de RTT, regulación de ritmo y control de congestión | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Protección de paquetes y cabecera, actualizaciones de claves y tokens Retry/de dirección | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Validación de ruta, DPLPMTUD, CIDs QUIC-LB y planificación multirruta | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Inicio rápido {#quick-start}

Valide constantes de negociación de versión QUIC y construya un `ConnectionId` seguro para el cable sin abrir un *socket* UDP:

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Alineación con especificaciones {#specification-alignment}

| Espec. | Título | Alcance |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Entramado de paquetes, flujos, control de flujo, validación de rutas, rotación de CID, tiempo de espera por inactividad |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Protección de paquetes Initial / Handshake / 1-RTT, protección de cabecera, actualización de claves |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Contabilidad de paquetes que generan ACK, estimador RTT, PTO, NewReno, regulador de envío |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Tramas `DATAGRAM` (`0x30`/`0x31`) y `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Controlador de congestión `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Máquina de estados DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Constantes de versión y GREASE (además de RFC 9369 `VERSION_2`, RFC 8701) | Constantes de `version` y manejo de GREASE |

## Mapa de módulos {#module-map}

| Área | Módulo | Tipos y funciones clave |
| --- | --- | --- |
| Manejadores de ejecución | `core.net.quic` y `core.net.quic.{connection, stream}` | `QuicConfig` (raíz), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Errores | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Versionado | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| IDs de conexión | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Grupo de CIDs | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CIDs de balanceador de carga | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (enrutamiento QUIC-LB) |
| Capa de paquetes | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Códec de tramas | `core.net.quic.frame` | `QuicFrame` (24 variantes), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Rangos ACK | `core.net.quic.ack_ranges` | `AckRanges` (disjuntos, estrictamente descendentes, brecha ≥ 2) |
| Parámetros de transporte | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Criptografía | `core.net.quic.crypto` y `core.net.quic.connection_sm.{keys, aead}` | Secretos/claves Initial, protección de cabecera, etiqueta Retry (`crypto`); derivación de claves Handshake/1-RTT y AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Validación de ruta | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, antiamplificación |
| Descubrimiento de MTU de ruta | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Planificación multirruta | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Máquina de estados de flujo | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Máquina de estados de conexión | `core.net.quic.connection_sm` | Fases tipadas (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Reinicio sin estado | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Pérdidas y recuperación | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Control de congestión | `core.net.quic.recovery.cc` | Protocolo `CongestionCtrl` + `NewReno`, `Cubic`, `Bbr` reexportados (`cc.{new_reno, cubic, bbr}`) |
| Actualización de claves (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Regulador de ritmo (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` de cubo de tokens, `PacerDecision` |
| Temporizador de inactividad (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Tokens de dirección (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transporte / bomba UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Fachada de alto nivel | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Observabilidad | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` devuelve `Maybe<PathId>`, seleccionando
la ruta elegible con la menor razón entre selecciones previas y peso (los
empates siguen el orden de rutas). Las rutas retiradas y las de peso cero se
omiten; un conjunto elegible vacío devuelve `Maybe.None`.

## Arquitectura {#architecture}

Cada conexión impulsa el ensamblado y regulación TX de paquetes, el descifrado y despacho RX de paquetes, y los temporizadores de detección de pérdidas / PTO dentro de un único `loop` + `select` de `ConnectionPump.run` consciente de cancelación (multiplexando cancelación, `sleep_until` y `UdpRecvFuture`) en lugar de tareas desacopladas:

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ loss-detection timer │<─── PTO / OnAck callbacks       │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│    app writes ──> ┌─────────────────┐   pacing   ┌───────────────┐          │
│                   │  TX: pump       │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - header prot. │            └───────────────┘          │
│                   │  - AEAD seal    │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    app reads <───  │  RX: pump       │<─── datagram ─────┘                  │
│                    │  - header open  │                                      │
│                    │  - AEAD open    │                                      │
│                    │  - frame decode │                                      │
│                    │  - SM dispatch  │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│          Connection SM (typed) ──> stream FC ──> {MAX_DATA, MAX_STREAM_DATA}│
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Tres compromisos de diseño moldean cada capa:

1. **Invariantes de protocolo verificados** — los constructores y transiciones de estado imponen la disjunción de rangos ACK (`AckRanges`), los límites antiamplificación (`sent <= 3 * received` antes de validar la ruta), los topes de CID activos (`CidPool`), la ventana de congestión mínima de NewReno (`2 * MAX_DATAGRAM_SIZE`) y las cotas de parámetros de transporte de RFC 9000 §18.2.
2. **Transiciones de fase tipadas** — `QuicConnectionSm<S>` avanza por `Initial`, `Handshake`, `OneRtt`, `Closing` y `Draining` consumiendo el estado previo, de modo que no puedan emitirse tramas 1-RTT antes de completarse el handshake.
3. **Cancelación en bucle único** — `ConnectionPump.run` impulsa TX, RX y los temporizadores de recuperación de forma cooperativa en un único bucle `select` resguardado por un `CancellationToken`, de modo que el cierre detiene limpiamente los tres a la vez.

### Reensamblado de flujos y rotación de CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` devuelve el prefijo contiguo a partir del siguiente byte sin leer junto con un indicador de si el flujo alcanzó su tamaño final. Los huecos dejan los fragmentos posteriores almacenados en búfer, y los fragmentos solapados o repetidos entregan cada byte una sola vez.
- `CidPool.on_new_connection_id(...)` valida el límite de CIDs activos tras contabilizar los retiros propuestos, devolviendo las secuencias a retirar en caso de admisión y dejando intactos los IDs activos y las marcas de retiro en caso de rechazo.

## Invariantes del protocolo {#protocol-invariants}

Invariantes clave de RFC 9000 / 9001 / 9002 aplicados en todo el árbol de módulos:

| Invariante | Aplicado en |
| --- | --- |
| `VERSION_1`, `VERSION_2` y `VERSION_NEGOTIATION` son mutuamente distintas; las versiones GREASE coinciden con `0x?A?A?A?A` | `core.net.quic.version` |
| La longitud de `ConnectionId` está estrictamente dentro de `0..=20` bytes | `core.net.quic.connection_id` |
| `AckRanges` permanece disjunto, estrictamente descendente y con brecha ≥ 2 | `core.net.quic.ack_ranges` |
| La asignación de número de paquete por espacio es estrictamente monótona (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| La ventana de congestión de NewReno permanece igual o superior a `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| El conteo de CIDs activos del par nunca excede `active_connection_id_limit` | `core.net.quic.cid_pool` |
| La salida del servidor previa a la validación satisface antiamplificación (`sent <= 3 * received`) | `core.net.quic.path` |
| Los parámetros de transporte satisfacen todas las cotas de RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| El plazo de inactividad avanza de forma monótona según RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## API de cliente/servidor de alto nivel y transporte UDP {#high-level-client-server-api-and-udp-transport}

Para el código de aplicación, `core.net.quic` exporta `QuicConfig`,
`QuicConnection`, `QuicListener` y `QuicStream`:

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` proporciona además constructores de opciones de extremo
(`QuicClientOptions`, `QuicServerOptions`) y mitades de flujo divididas
(`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)` conservando
el ID del flujo). Los constructores de opciones exponen `transport_params()`
(ventana de conexión de 1 MiB para cliente, 10 MiB para servidor); tenga en
cuenta que `QuicClient.connect` y `QuicServer.bind` en `core.net.quic.api` son
actualmente *stubs* sin cablear que devuelven `Result.Err(...)` (use
`core.net.quic.{QuicConnection, QuicListener}` o `connection_sm` +
`RealUdpTransport` / `ServerListener`).

En la capa de transporte:

- `RealUdpTransport.bind` enlaza una dirección UDP (`local_addr()` devuelve el puerto efímero asignado cuando se enlaza al puerto `0`), entrega datagramas completos (`bytes()`, `peer_address()`, `ecn()`), rechaza datagramas que superen `max_datagram_size()` con `TransportError.TooLarge` y libera el puerto al llamar a `close()`. `core.net.quic.transport.batch_io` define la interfaz UDP por lotes (`RealBatchUdp`, `BatchCapabilities`), aunque los ganchos de núcleo `recvmmsg`/`sendmmsg` de Linux están actualmente sin cablear y recurren a E/S de datagrama único.
- `ServerListener.bind` multiplexa un único socket UDP entre conexiones entrantes mediante `receive_one().await` y `accept().await`, enrutando los paquetes Initial retransmitidos del cliente dirigidos ya sea al DCID original o al SCID elegido por el servidor.
- `SimNetwork` proporciona una red determinista de datagramas en memoria con pérdida de paquetes configurable para pruebas de simulación (`with_reorder_rate_bp` se almacena en `SimNetwork`, mientras que la simulación de reordenamiento y latencia aún no se aplica en `SimUdpTransport`).

:::note{title="Nota del intérprete para credenciales TLS dinámicas"}
Liberar la última sesión de servidor en `ServerListener` puede informar
actualmente un error de destrucción sobre una credencial TLS asignada en
montículo después de haber liberado el puerto UDP.
:::

## Descenso hacia `connection_sm` {#dropping-down-to-connectionsm}

Use `core.net.quic.connection_sm` al integrar QUIC con una capa de datagramas
personalizada o `SimNetwork`. `QuicConnectionSm<S>` avanza mediante transiciones
que consumen el estado (`promote_to_handshake`, `promote_to_app`, `close`,
`recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver`
ingiere fragmentos TLS mediante
`receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk`
reside en `core.net.quic.connection_sm.dispatch`) y expone la finalización
verificada mediante `completion()`.

| Paso del bucle de eventos | Punto de entrada |
| --- | --- |
| Analizar paquete entrante | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drenar tramas salientes | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Comprobar finalización del handshake | `HandshakeDriver.handshake_complete() -> Bool`, luego `promote_to_app` |
| Avanzar temporizadores de ruta | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Control de congestión {#congestion-control}

Los tres controladores implementan `core.net.quic.recovery.cc.CongestionCtrl`:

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

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — algoritmo de referencia RFC 9002, predeterminado en `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — controlador de crecimiento cúbico RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — máquina de estados BBR (`Startup`, `Drain`, `ProbeBw`, `ProbeRtt`) con filtros en ventana para ancho de banda y RTT mínimo.

## Observabilidad {#observability}

Rellene `QuicStats` mediante `set_counter` (totales acumulados) y `set_gauge`
(lecturas instantáneas como RTT suavizado) utilizando nombres de métrica tipados
de `core.net.quic.stats`. `EndpointStats.merge_connection` suma los contadores
entre instantáneas (evite fusionar dos veces la misma instantánea acumulada) y
conserva el último valor de indicador distinto de cero.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Las muestras de extremo no llevan etiqueta de conexión; las muestras agregadas de
conexión utilizan `conn="aggregate"`.

## Páginas de análisis en profundidad {#deep-dive-pages}

- [Tramas (RFC 9000 §19)](/es/docs/stdlib/net/quic/frames) — las 24 variantes de `QuicFrame`, codificación varint y reglas de sondeo y generación de ACK.
- [Paquetes (RFC 9000 §17)](/es/docs/stdlib/net/quic/packets) — cabeceras largas Initial / Handshake / 0-RTT / Retry, cabecera corta 1-RTT, negociación de versión y coalescencia.
- [Criptografía (RFC 9001)](/es/docs/stdlib/net/quic/crypto) — secretos Initial, sellado/apertura AEAD, protección de cabecera, etiqueta de integridad Retry y actualizaciones de claves.
- [Parámetros de transporte (RFC 9000 §18)](/es/docs/stdlib/net/quic/transport-params) — catálogo completo de parámetros, validación de cotas y disposición en el cable.
- [Recuperación (RFC 9002)](/es/docs/stdlib/net/quic/recovery) — detección de pérdidas, estimador RTT, retroceso PTO, NewReno / CUBIC / BBR, regulación de ritmo y descubrimiento PMTU.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `core.net.quic` (paraguas) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` y `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Véase también {#see-also}

- [`core.net.h3` / `core.net.http3`](/es/docs/stdlib/net/http3/) — HTTP/3 y QPACK superpuestos sobre QUIC.
- [`core.net.tls13`](/es/docs/stdlib/net/tls/) — handshake TLS 1.3 transportado dentro de tramas `CRYPTO` de QUIC.
- [`core.net.weft`](/es/docs/stdlib/net/weft/overview) — marco de servidor HTTP que integra extremos QUIC/HTTP/3.

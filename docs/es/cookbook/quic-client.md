---
title: Cliente QUIC
description: Construye una oferta de cliente QUIC y codifica sus parámetros de transporte.
locale: "es"
canonicalId: "cookbook/quic-client"
canonicalSha256: "52bd37e85ba62aa4"
slug: "/es/docs/cookbook/quic-client"
---

# Cliente QUIC {#quic-client}

`QuicClientOptions.default()` construye la oferta TLS y los parámetros de
transporte del cliente. El almacén de confianza predeterminado está vacío.
Usa `QuicClientOptions.with_system_trust()` para solicitar los anclajes
de confianza del sistema y `with_alpn(protocols)` para establecer los
protocolos de aplicación que se ofrecerán.

## Codificar la oferta del cliente {#encode-the-client-advertisement}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    print(wire.len());
}
```

La oferta codificada ocupa 53 bytes. Concede al par una ventana de
recepción de conexión de 1 MiB y 256 KiB en cada flujo. Los recuentos
iniciales de flujos son 100 flujos bidireccionales y 100 flujos
unidireccionales. El tiempo de espera de inactividad es de 30 segundos y
el límite de IDs de conexión activos es dos.

## Conexión {#connecting}

`QuicClient.connect(authority, opts).await` resuelve la autoridad. Los
errores de resolución producen `QuicClientError.Resolve`. Tras la
resolución, la fachada informa `QuicClientError.Handshake` porque el
controlador de conexión UDP/TLS no está disponible. Abrir flujos y
enviar datagramas requiere una conexión negociada y crédito de control
de flujo del par.

## Observabilidad {#observability}

Registra las mediciones recogidas por la aplicación en una instantánea
`QuicStats`. Un contador almacena un total acumulado observado. Los
indicadores almacenan mediciones individuales como el RTT suavizado en
microsegundos y la ventana de congestión en bytes.

```verum
mount core.net.quic.stats.{QuicStats, QuicCounter, QuicGauge};
mount core.net.quic.stats_prometheus.render_connection;

fn connection_metrics(lost: UInt64, rtt_us: UInt64, cwnd_bytes: UInt64) -> Text {
    let mut stats = QuicStats.new();
    stats.set_counter(QuicCounter.PacketsLost, lost);
    stats.set_gauge(QuicGauge.RttSmoothedUs, rtt_us);
    stats.set_gauge(QuicGauge.CongestionWindowBytes, cwnd_bytes);
    render_connection(&stats, &Text.from("conn-1"))
}
```

Las muestras generadas llevan la etiqueta de conexión `conn="conn-1"`.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — referencia del módulo +
  matriz de descarga de teoremas V.
- [Paquetes](/es/docs/stdlib/net/quic/packets) — formatos de cable QUIC.
- [`core.net.h3.client`](/es/docs/stdlib/net/http3/) — API de
  peticiones y respuestas H3 construida encima.

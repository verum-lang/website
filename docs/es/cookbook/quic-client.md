---
title: Cliente QUIC
description: Construye una oferta de cliente QUIC y codifica sus parámetros de transporte.
locale: "es"
canonicalId: "cookbook/quic-client"
canonicalSha256: "d19032c8a974f756"
slug: "/es/docs/cookbook/quic-client"
---

# Cliente QUIC {#quic-client}

`QuicClientOptions.default()` construye la oferta TLS 1.3 y los parámetros de
transporte QUIC del cliente. El almacén de confianza predeterminado está vacío
(`TrustStore.empty()`). Usa `QuicClientOptions.with_system_trust()` para
solicitar los certificados raíz del sistema y `with_alpn(protocols)`
(`List<List<Byte>>`) para indicar los protocolos de aplicación codificados en
bytes a ofrecer.

## Codificar el anuncio del cliente {#encode-the-client-advertisement}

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

El anuncio codificado ocupa 53 bytes. Concede al par una ventana de recepción
de conexión de 1 MiB y 256 KiB en cada flujo. Los recuentos iniciales son 100
flujos bidireccionales y 100 unidireccionales. El tiempo de inactividad es de
30 segundos y el límite de identificadores de conexión activos es dos.

## Conexión {#connecting}

`QuicClient.connect(authority, opts).await` divide `authority` (`"host:port"`,
con puerto 443 por defecto si se omite) y lo resuelve mediante
`core.net.dns.resolve_async`. Los errores de resolución producen
`QuicClientError.Resolve`. Tras la resolución, la fachada de alto nivel
devuelve `QuicClientError.Handshake` porque el transporte UDP/TLS de handshake
del cliente no está disponible. Abrir flujos (`open_bidi_stream`,
`open_uni_stream`), enviar datagramas (`send_datagram`) y cerrar (`close`)
devuelven `QuicClientError.Closed` mientras no exista una conexión negociada ni
crédito de control de flujo del par.

## Observabilidad {#observability}

Registra las mediciones recopiladas por la aplicación en una instantánea
`QuicStats`. Un contador almacena un total acumulado observado. Los indicadores
(`Gauges`) registran mediciones individuales como el RTT suavizado en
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

Las muestras renderizadas llevan la etiqueta de conexión `conn="conn-1"`.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — referencia del módulo y matriz
  de contratos de refinamiento.
- [Paquetes](/es/docs/stdlib/net/quic/packets) — formatos de red de QUIC.
- [`core.net.h3.client`](/es/docs/stdlib/net/http3/) — API de
  peticiones/respuestas HTTP/3 construida encima.

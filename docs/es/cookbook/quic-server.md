---
title: Servidor QUIC
description: Codifica los parámetros de transporte del servidor QUIC e inspecciona la API del listener.
locale: "es"
canonicalId: "cookbook/quic-server"
canonicalSha256: "1a34b14d0fe8715e"
slug: "/es/docs/cookbook/quic-server"
---

# Servidor QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` recibe una cadena de
certificados DER comenzando por el certificado hoja y un
`Heap<dyn CertSigner>`. Implementa el protocolo del firmante de
`core.net.tls13.handshake.server_sm` para seleccionar un esquema de firma
TLS y firmar una entrada `CertificateVerify`. Leer los parámetros de
transporte anunciados no utiliza la clave de firma. El intérprete puede
informar un error de destrucción al liberar un firmante de protocolo en
caja. Para inspeccionar la oferta del servidor independientemente de las
credenciales, usa `TransportParams.server_defaults()`.

Para cadenas de certificados PEM, `Certificate.from_pem_chain` en
`core.security.x509.credential` conserva el orden de los bloques de
certificado.

## Oferta del servidor {#server-advertisement}

`opts.transport_params()` toma prestados los parámetros para pasarlos a
`core.net.quic.transport_params.encode`. El servidor concede a su par una
ventana de recepción de conexión de 10 MiB y 1 MiB en cada flujo.
Anuncia 128 flujos en cada dirección, un tiempo de espera de inactividad
de 30 segundos y un límite de cuatro IDs de conexión activos. Usa
`opts.with_alpn(protocols)` para establecer las preferencias ALPN del
servidor.

## Escucha {#listening}

`QuicServer.bind(addr, opts).await` analiza la dirección de escucha. La
fachada devuelve `QuicServerError.Bind` ante un fallo de análisis o un
transporte de escucha UDP no disponible. Un oyente exitoso y un
handshake TLS completado son requisitos previos para aceptar una conexión
y sus flujos.

## Observabilidad {#observability}

Mantén un `EndpointStats` en el componente que recopila las mediciones.
Combina una sola vez la instantánea final de cada conexión y actualiza
el indicador de conexiones activas cuando cambie el recuento.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Pasa la instantánea del punto de conexión a `render_endpoint` de
`core.net.quic.stats_prometheus` para generar el texto de una respuesta de
métricas.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — referencia del módulo.
- [Parámetros de transporte](/es/docs/stdlib/net/quic/transport-params) —
  qué se anuncia en el `EncryptedExtensions` del servidor.
- [Handshake TLS 1.3](/es/docs/stdlib/net/tls/handshake) — máquina de
  estados tipada del servidor que dirige cada handshake.

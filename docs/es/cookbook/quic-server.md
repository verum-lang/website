---
title: Servidor QUIC
description: Codifica los parámetros de transporte del servidor QUIC e inspecciona la API del listener.
locale: "es"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/es/docs/cookbook/quic-server"
---

# Servidor QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` recibe una cadena de certificados
DER con la hoja primero (`List<List<Byte>>`) y un `Heap<dyn CertSigner>`.
Implementa el protocolo `CertSigner` de `core.net.tls13.handshake.server_sm`
para seleccionar un esquema de firma TLS (`scheme(&self) -> SignatureScheme`) y
firmar la entrada `CertificateVerify` (`sign(&self, scheme, signed_input)`).
Leer los parámetros de transporte anunciados no invoca la clave de firma. Para
inspeccionar el anuncio del servidor independientemente de las credenciales,
usa `TransportParams.server_defaults()`.

Para cadenas de certificados PEM, `Certificate.from_pem_chain` en
`core.security.x509.credential` conserva el orden de los bloques de certificado.

## Anuncio del servidor {#server-advertisement}

`opts.transport_params()` toma prestados los parámetros para pasarlos a
`core.net.quic.transport_params.encode`. El servidor concede a su par una
ventana de recepción de conexión de 10 MiB y 1 MiB por flujo. Anuncia 128
flujos en cada dirección, un tiempo de inactividad de 30 segundos y un límite
de cuatro identificadores de conexión activos. Usa `opts.with_alpn(protocols)`
(`List<List<Byte>>`) para definir las preferencias ALPN del servidor.

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

El anuncio predeterminado del servidor codificado ocupa 53 bytes.

## Escucha {#listening}

`QuicServer.bind(addr, opts).await` analiza `addr` mediante
`SocketAddr.from_text`. La fachada de alto nivel devuelve
`QuicServerError.Bind` ante un fallo de análisis de dirección o cuando el
transporte UDP de escucha no está disponible. `accept().await` devuelve
`QuicServerError.Closed` sin un listener enlazado, y `accept_loop(handler)`
itera `accept()` hasta recibir `QuicServerError.Closed`. Un transporte de
escucha enlazado y un handshake TLS completado son requisitos previos para una
conexión aceptada y sus flujos.

## Observabilidad {#observability}

Mantén un `EndpointStats` en el componente que recopila las mediciones. Fusiona
la instantánea final de cada conexión una sola vez y actualiza el indicador de
conexiones activas cuando cambie el recuento.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Pasa la instantánea del endpoint a `render_endpoint` de
`core.net.quic.stats_prometheus` para generar la salida en formato de texto de
Prometheus para una respuesta de métricas.

## Véase también {#see-also}

- [`core.net.quic`](/es/docs/stdlib/net/quic/) — referencia del módulo.
- [Parámetros de transporte](/es/docs/stdlib/net/quic/transport-params) — qué
  se anuncia en las `EncryptedExtensions` del servidor.
- [Handshake TLS 1.3](/es/docs/stdlib/net/tls/handshake) — máquina de estados
  tipada del servidor que dirige cada handshake.

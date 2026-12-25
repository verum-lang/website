---
title: Server QUIC
description: Codificare i parametri di trasporto del server QUIC e ispezionare l'API del listener.
locale: "it"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/it/docs/cookbook/quic-server"
---

# Server QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` accetta una catena di certificati
DER a partire dalla foglia (`List<List<Byte>>`) e un `Heap<dyn CertSigner>`.
Implementa il protocollo `CertSigner` da `core.net.tls13.handshake.server_sm`
per selezionare uno schema di firma TLS (`scheme(&self) -> SignatureScheme`) e
firmare un input CertificateVerify (`sign(&self, scheme, signed_input)`). La
lettura dei parametri di trasporto annunciati non invoca la chiave di firma.
Per ispezionare l'annuncio del server indipendentemente dalle credenziali, usa
`TransportParams.server_defaults()`.

Per catene di certificati PEM, `Certificate.from_pem_chain` in
`core.security.x509.credential` preserva l'ordine dei blocchi di certificato.

## Annuncio del server {#server-advertisement}

`opts.transport_params()` prende in prestito i parametri da passare a
`core.net.quic.transport_params.encode`. Il server concede al proprio peer una
finestra di ricezione della connessione di 10 MiB e 1 MiB su ciascuno stream.
Annuncia 128 stream per ogni direzione, un timeout di inattività di 30 secondi e
un limite di quattro ID di connessione attivi. Usa `opts.with_alpn(protocols)`
(`List<List<Byte>>`) per impostare le preferenze ALPN del server.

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

L'annuncio predefinito codificato del server occupa 53 byte.

## Ascolto {#listening}

`QuicServer.bind(addr, opts).await` analizza `addr` tramite `SocketAddr.from_text`.
La facciata ad alto livello restituisce `QuicServerError.Bind` in caso di
errore nell'analisi dell'indirizzo o se il trasporto listener UDP non è
disponibile. `accept().await` restituisce `QuicServerError.Closed` senza un
listener associato, e `accept_loop(handler)` esegue `accept()` fino a
`QuicServerError.Closed`. Un trasporto listener associato e un handshake TLS
completato sono prerequisiti per una connessione accettata e i suoi stream.

## Osservabilità {#observability}

Mantieni un `EndpointStats` nel componente che raccoglie le misurazioni. Unisci
una sola volta lo snapshot finale di ogni connessione e aggiorna il gauge delle
connessioni attive quando il conteggio cambia.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Passa lo snapshot dell'endpoint a `render_endpoint` da
`core.net.quic.stats_prometheus` per produrre l'output in formato testo
Prometheus per una risposta delle metriche.

## Vedi anche {#see-also}

- [`core.net.quic`](/it/docs/stdlib/net/quic/) — riferimento del modulo.
- [Parametri di trasporto](/it/docs/stdlib/net/quic/transport-params) —
  ciò che viene annunciato nelle `EncryptedExtensions` del server.
- [Handshake TLS 1.3](/it/docs/stdlib/net/tls/handshake) — macchina a stati
  tipizzata del server che guida ciascun handshake.

---
title: Serveur QUIC
description: Encoder les paramètres de transport du serveur QUIC et inspecter l’API d’écoute.
locale: "fr"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/fr/docs/cookbook/quic-server"
---

# Serveur QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` prend une chaîne de certificats
DER commençant par la feuille (`List<List<Byte>>`) et un `Heap<dyn CertSigner>`.
Implémentez le protocole `CertSigner` de `core.net.tls13.handshake.server_sm`
pour choisir un schéma de signature TLS (`scheme(&self) -> SignatureScheme`) et
signer l'entrée `CertificateVerify` (`sign(&self, scheme, signed_input)`). La
lecture des paramètres de transport annoncés n'invoque pas la clé de signature.
Pour inspecter l'annonce du serveur indépendamment des justificatifs, utilisez
`TransportParams.server_defaults()`.

Pour les chaînes de certificats PEM, `Certificate.from_pem_chain` dans
`core.security.x509.credential` préserve l'ordre des blocs de certificat.

## Annonce du serveur {#server-advertisement}

`opts.transport_params()` emprunte les paramètres à transmettre à
`core.net.quic.transport_params.encode`. Le serveur accorde à son pair une
fenêtre de réception de connexion de 10 Mio et de 1 Mio sur chaque flux. Il
annonce 128 flux dans chaque direction, un délai d'inactivité de 30 secondes et
une limite de quatre identifiants de connexion actifs. Utilisez
`opts.with_alpn(protocols)` (`List<List<Byte>>`) pour définir les préférences
ALPN du serveur.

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

L'annonce serveur par défaut encodée occupe 53 octets.

## Écoute {#listening}

`QuicServer.bind(addr, opts).await` analyse `addr` via `SocketAddr.from_text`.
La façade de haut niveau renvoie `QuicServerError.Bind` en cas d'échec
d'analyse de l'adresse ou lorsque le transport UDP d'écoute n'est pas
disponible. `accept().await` renvoie `QuicServerError.Closed` sans écouteur
lié, et `accept_loop(handler)` appelle `accept()` jusqu'à recevoir
`QuicServerError.Closed`. Un transport d'écoute lié et une poignée de main TLS
achevée sont requis avant d'accepter une connexion et ses flux.

## Observabilité {#observability}

Conservez un `EndpointStats` dans le composant qui collecte les mesures.
Fusionnez une seule fois l'instantané final de chaque connexion et mettez à
jour la jauge des connexions actives lorsque le nombre évolue.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Passez l'instantané du point de terminaison à `render_endpoint` de
`core.net.quic.stats_prometheus` afin de produire le texte d'exposition
Prometheus pour une réponse de métriques.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — référence du module.
- [Paramètres de transport](/fr/docs/stdlib/net/quic/transport-params) — ce qui
  est annoncé dans les `EncryptedExtensions` du serveur.
- [Poignée de main TLS 1.3](/fr/docs/stdlib/net/tls/handshake) — machine à
  états typée côté serveur pilotant chaque poignée de main.

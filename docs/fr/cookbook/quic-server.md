---
title: Serveur QUIC
description: Encoder les paramètres de transport du serveur QUIC et inspecter l’API d’écoute.
locale: "fr"
canonicalId: "cookbook/quic-server"
canonicalSha256: "1a34b14d0fe8715e"
slug: "/fr/docs/cookbook/quic-server"
---

# Serveur QUIC {#quic-server}

`QuicServerOptions.from_cert(chain, signer)` prend une chaîne de certificats DER
feuille en premier et un `Heap<dyn CertSigner>`. Implémentez le protocole de
signataire issu de `core.net.tls13.handshake.server_sm` pour sélectionner un
schéma de signature TLS et signer une entrée CertificateVerify. La lecture des
paramètres de transport annoncés n’utilise pas la clé de signature.
L’interprète peut signaler une erreur de destruction lorsqu’il libère un
signataire de protocole alloué sur le tas. Pour inspecter l’annonce serveur
indépendamment des identifiants, utilisez `TransportParams.server_defaults()`.

Pour les chaînes de certificats PEM, `Certificate.from_pem_chain` dans
`core.security.x509.credential` préserve l’ordre des blocs de certificat.

## Annonce serveur {#server-advertisement}

`opts.transport_params()` emprunte les paramètres à passer à
`core.net.quic.transport_params.encode`. Le serveur accorde à son pair une
fenêtre de réception de connexion de 10 MiB et de 1 MiB sur chaque flux. Il
annonce 128 flux dans chaque direction, un délai d’inactivité de 30 secondes et
une limite d’identifiants de connexion actifs de quatre. Utilisez
`opts.with_alpn(protocols)` pour définir les préférences ALPN du serveur.

## Écoute {#listening}

`QuicServer.bind(addr, opts).await` analyse l’adresse d’écoute. La façade
retourne `QuicServerError.Bind` en cas d’échec d’analyse ou de transport
d’écoute UDP indisponible. Un écouteur opérationnel et une poignée de main TLS
achevée sont des prérequis pour accepter une connexion et ses flux.

## Observabilité {#observability}

Conservez un `EndpointStats` dans le composant qui collecte les mesures.
Fusionnez une seule fois l’instantané final de chaque connexion et mettez à jour
la jauge des connexions actives lorsque le compteur change.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

Passez l’instantané du point de terminaison à `render_endpoint` de
`core.net.quic.stats_prometheus` pour produire le texte d’une réponse de métriques.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — référence du module.
- [Paramètres de transport](/fr/docs/stdlib/net/quic/transport-params) —
  ce qui est annoncé dans les `EncryptedExtensions` du serveur.
- [Poignée de main TLS 1.3](/fr/docs/stdlib/net/tls/handshake) — machine à
  états typée du serveur pilotant chaque poignée de main.

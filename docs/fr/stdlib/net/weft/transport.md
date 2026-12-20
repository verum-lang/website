---
sidebar_position: 9
title: "Transport — protocole duplex d’octets"
description: "WeftTransport — transport duplex d’octets abstrait avec lecture sensible à l’annulation, implémentation générale pour TcpStream, et socle pour TCP brut, TLS, UDS, vsock et les futurs flux bidirectionnels QUIC."
locale: "fr"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "42134df461ee5f7d"
slug: "/fr/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastructure permettant au pipeline de connexion HTTP/1.1 de fonctionner
de manière uniforme sur TCP brut, TCP encapsulé dans TLS, les sockets de
domaine Unix et (à terme) les flux bidirectionnels QUIC.

Source : `core/net/weft/transport.vr`.

## `WeftTransport` — le protocole duplex d’octets {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Adresse du pair pour la journalisation, le traçage et les listes d’accès.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Effectue une tentative de lecture non bloquante. `Pending` doit laisser
    /// `buf` inchangé et demander un nouveau sondage afin que l’annulation et
    /// les échéances restent observables entre deux tentatives.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Lecture annulable. Le Result externe est le canal d’annulation ;
    /// le Result interne est le résultat normal de la lecture. Le pipeline
    /// de connexion pilote cette méthode afin que le jeton d’arrêt de
    /// l’écouteur atteigne les lectures disponibles en temps borné.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Écriture — peut être partielle ; le pipeline de connexion réessaie
    /// jusqu’à ce que `buf` soit entièrement vidé.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Prend possession d’une trame et renvoie un succès une fois tous les octets écrits.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Demi-fermeture dans le sens d’écriture. No-op autorisé pour les
    /// transports sans arrêt significatif (boucle locale vsock, mocks en mémoire).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Les implémentations **doivent** prendre en charge l’annulation sur
`read_cancellable` — c’est ce qui permet au jeton d’arrêt de l’écouteur
d’atteindre les lectures disponibles en temps borné.

`write_async` **peut** ignorer l’annulation — l’écriture d’une réponse doit
toujours s’achever une fois commencée. La phase d’arrêt brutal de l’arrêt
gracieux sert de soupape de sécurité pour les écritures bloquées.

## Implémentation générale pour `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        TcpStream.peer_addr(self)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        TcpStream.read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        TcpStream.write_async(self, buf).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        TcpStream.shutdown(self, Shutdown.Write)
    }
}
```

`TcpStream` expose déjà les méthodes attendues ici — définir le protocole
séparément nous permet d’ajouter une implémentation générale sans toucher au
module TCP sous-jacent, et fournit un point de liaison unique pour les
adaptateurs TLS, UDS, vsock et de flux bidirectionnels QUIC.

## Autres implémentations {#other-implementors}

| Type | Module | Remarques |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implémentation générale, dans ce fichier. |
| `TlsTransport` | `core.net.weft.tls` | Expose un `TlsStream` établi à l’exécuteur HTTP. |
| `UnixStream` | `core.net.unix` | UDS — implémentation générale dans le module unix. |
| `VsockStream` | (prévu) | vsock pour les cas limites VM-hôte. |
| `QuicBidiStream` | (prévu) | Un flux bidirectionnel QUIC en tant que transport. |
| `MemPipe` | tests | Transport en mémoire pour les tests unitaires. |

## Pourquoi des tampons `List<Int>` ? {#why-list-buffers}

La couche socket existante de la bibliothèque standard transfère les octets
via `List<Int>` (voir `core.net.tcp`). Le protocole de transport conserve
cette forme afin d’éviter une réécriture perturbatrice de toute la
bibliothèque standard. Une migration future vers `List<Byte>` (optimisation
de la phase 5) ne modifiera que ce seul fichier sans toucher au pipeline de
connexion.

## Contrat d’annulation {#cancellation-contract}

Le `Result<_, CancellationError>` externe constitue le canal d’annulation :
lorsque le jeton est annulé, `read_cancellable` renvoie
`Err(CancellationError.Cancelled)` au lieu de bloquer indéfiniment.
L’environnement d’exécution enregistre un gestionnaire d’annulation qui
annule l’appel système noyau `recv` disponible.

Le `Result<Int, IoError>` interne représente le résultat normal de la
lecture : le nombre d’octets lus ou une erreur d’E/S. `0` signifie EOF /
fermeture propre.

`write_async` ne dispose pas du canal d’annulation externe — une fois que
l’environnement d’exécution remet un tampon au noyau, le retirer expose à
des situations de compétition et n’en vaut pas la complexité. Si une
écriture doit être interrompue, l’écouteur appelle `shutdown_write` pour
demi-fermer le socket ; l’écriture suivante échoue et la tâche de connexion
peut se terminer.

## État {#status}

- **Implémentation** : terminée (protocole plus implémentation générale pour `TcpStream`).
- **Conformité** : testée implicitement par chaque suite utilisant un transport.
- **Phase** : phase 1 close ; les implémentations UDS et vsock sont des suites prévues en phase 4.

## Documentation connexe {#related-documentation}

- [Connexion — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Écouteur](./listener)

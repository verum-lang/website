---
sidebar_position: 9
title: "Transport — protocole duplex d’octets"
description: "WeftTransport — protocole duplex d’octets abstrait sur List<Byte> avec lectures sensibles à l’annulation, échéances de phase et implémentation générale pour TcpStream."
locale: "fr"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "9aa3516251634965"
slug: "/fr/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastructure permettant au pipeline de connexion HTTP/1.1 de fonctionner
de manière uniforme sur TCP brut, TCP encapsulé dans TLS et d’autres supports
duplex d’octets.

Source : `core/net/weft/transport.vr`.

## `WeftTransport` — le protocole duplex d’octets {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Adresse du pair pour la journalisation, le traçage et les listes d’accès.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Effectue une tentative de lecture non bloquante. `Pending` laisse
    /// `buf` inchangé et demande un nouveau sondage afin que l’annulation et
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

    /// Effectue une tentative d’écriture et signale le nombre d’octets acceptés.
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

`write_async` et `write_frame` **peuvent** ignorer l’annulation — l’écriture
d’une réponse doit s’achever une fois commencée. La phase d’arrêt brutal de
l’arrêt gracieux sert de soupape de sécurité pour les écritures bloquées.

## Échéances de phase et `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Aux côtés de `WeftTransport`, `core.net.weft.transport` fournit des primitives
explicites de sondage annulable sensibles aux échéances :

```verum
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

public type WeftReadFuture<T: WeftTransport> is {
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
};

public fn read_until<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
    deadline: Maybe<Instant>,
) -> WeftReadFuture<T>;

public async fn transport_read_cancellable<T: WeftTransport>(
    stream: &mut T,
    buf: &mut List<Byte>,
    token: &CancellationToken,
) -> Result<Result<Int, IoError>, CancellationError>;
```

`read_deadline(ms)` convertit un budget positif en millisecondes en un
`Instant` monotone absolu (`0` ou les valeurs négatives renvoient `Maybe.None`,
désactivant le budget). Construire `WeftReadFuture` via `read_until`
n’effectue aucune E/S. À chaque appel à `poll`, il vérifie d’abord
`token.throw_if_cancelled()`, puis
`read_deadline_elapsed(deadline, Instant.now())`, et n’invoque
`poll_transport_read` qu’ensuite — l’annulation a donc priorité si elle
coïncide avec la disponibilité ou l’expiration de l’échéance.
`transport_read_cancellable` adapte `read_until` avec `Maybe.None` à la forme
imbriquée `Result<Result<Int, IoError>, CancellationError>`.

## Implémentation générale pour `TcpStream` {#blanket-impl-for-tcpstream}

```verum
mount core.net.tcp.{TcpStream, Shutdown};

implement WeftTransport for TcpStream {
    fn peer_addr(&self) -> Result<SocketAddr, IoError> {
        self.peer_addr()
    }

    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>> {
        self.poll_read(cx, buf)
    }

    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError> {
        transport_read_cancellable(self, buf, token).await
    }

    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError> {
        self.write_async(buf).await
    }

    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError> {
        self.write_all_bytes(bytes.as_slice()).await
    }

    async fn shutdown_write(&mut self) -> Result<(), IoError> {
        self.shutdown(Shutdown.Write)
    }
}
```

Définir le protocole séparément de `core.net.tcp` permet à `TcpStream` d’adopter
`WeftTransport` via une implémentation générale tout en offrant aux adaptateurs
TLS et aux transports personnalisés un point de liaison unique.

## Autres implémentations {#other-implementors}

| Type | Module | Remarques |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implémentation générale dans `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Expose un `TlsStream` établi aux exécuteurs HTTP et WebSocket. |
| Transports personnalisés / simulés | Code utilisateur ou de test | Tout type implémentant `WeftTransport` (tel qu’un tube en mémoire pour les tests) fonctionne avec `serve_http1` et `WsSession`. |

Les implémentations de `WeftTransport` pour les sockets de domaine Unix
(`UnixStream`), vsock et les flux bidirectionnels QUIC ne sont pas incluses
dans `core.net.weft`.

## Tampons typés en octets {#byte-typed-buffers}

`WeftTransport` fait circuler `List<Byte>` de bout en bout à travers
`poll_transport_read`, `read_cancellable`, `write_async` et `write_frame`,
correspondant directement à `AsyncRead` et `AsyncWrite` sans aucune conversion
d’élément par `await`.

## Contrat d’annulation {#cancellation-contract}

Dans `read_cancellable`, le `Result<_, CancellationError>` externe transporte
l’annulation : lorsque le jeton se déclenche, `WeftReadFuture.poll` renvoie
`WeftReadError.Cancelled(reason)` et `transport_read_cancellable` convertit ce
résultat en `Result.Err(reason)`. Le `Result<Int, IoError>` interne représente
le résultat normal de la lecture : le nombre d’octets lus ou une erreur d’E/S,
`0` indiquant EOF / une fermeture propre.

Entre deux sondages `Poll.Pending`, `WeftReadFuture` réveille le `Waker` de
l’appelant afin que l’annulation et les échéances de phase restent observables
sous sondage coopératif même si aucun événement de disponibilité du transport
n’arrive ; ce nouveau sondage coopératif n’est pas un réveil de réacteur mis en
veille et ne garantit pas de latence de réveil particulière.

`write_async` et `write_frame` n’exposent pas de canal d’annulation externe —
une fois que l’environnement d’exécution remet un tampon au noyau, le retirer
expose à des situations de compétition. Lorsqu’une écriture doit être
interrompue pendant un arrêt brutal, l’écouteur appelle `shutdown_write` pour
demi-fermer le socket afin que les écritures suivantes échouent et que la tâche
de connexion puisse se terminer.

## État {#status}

- **Implémentation** : protocole `WeftTransport`, fonctions auxiliaires `WeftReadFuture` / `read_until` / `read_deadline`, implémentation générale pour `TcpStream` et adaptateur `TlsTransport`.
- **Limitations** : les adaptateurs `WeftTransport` intégrés pour les sockets de domaine Unix, vsock et les flux bidirectionnels QUIC sont indisponibles ; `WeftReadFuture` repose sur un nouveau sondage coopératif plutôt que sur la mise en veille dans le réacteur.

## Documentation connexe {#related-documentation}

- [Connexion — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Écouteur](./listener)

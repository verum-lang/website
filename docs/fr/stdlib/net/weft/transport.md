---
sidebar_position: 9
title: "Transport — protocole duplex d’octets"
description: "WeftTransport — protocole duplex d’octets abstrait sur List<Byte> avec lectures sensibles à l’annulation, échéances de phase et implémentation concrète pour TcpStream."
status: partial
status_detail: "core-tests/net/weft/transport réussit sous l'interpréteur en couvrant read_deadline, la sémantique aux bornes de read_deadline_elapsed et le formatage de WeftReadError ; les E/S WeftTransport sur sockets réels et la parité AOT native nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/net/weft/transport"
canonicalSha256: "ef30631607e4ed63"
slug: "/fr/docs/stdlib/net/weft/transport"
---

# `core.net.weft.transport` {#core-net-weft-transport}

Infrastructure permettant au pipeline de connexion HTTP/1.1 de fonctionner de manière uniforme sur TCP brut, TCP encapsulé dans TLS et d’autres supports duplex d’octets.

Source : `core/net/weft/transport.vr`.

## Démarrage rapide {#quick-start}

Calculez une échéance de phase facultative avec `read_deadline` et vérifiez si elle est écoulée par rapport à `Instant.now()` :

```verum
mount core.net.weft.transport.{read_deadline, read_deadline_elapsed};
mount core.time.instant.{Instant};

fn main() {
    let no_deadline = read_deadline(0);
    assert(no_deadline.is_none());
    let deadline = read_deadline(5_000);
    assert(deadline.is_some());
    assert(!read_deadline_elapsed(deadline, Instant.now()));
    print("weft transport deadline ok\n");
}
```

## `WeftTransport` — le protocole duplex d’octets {#wefttransport-the-byte-duplex-protocol}

```verum
public type WeftTransport is protocol {
    /// Adresse du pair pour la journalisation, le traçage et les listes d’accès.
    fn peer_addr(&self) -> Result<SocketAddr, IoError>;

    /// Effectue une tentative de lecture non bloquante. `Pending` laisse `buf`
    /// inchangé et demande une nouvelle interrogation afin que l’annulation et
    /// les échéances restent observables entre deux tentatives.
    fn poll_transport_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<Result<Int, IoError>>;

    /// Lecture annulable. Le Result externe est le canal d’annulation ;
    /// le Result interne est l’issue normale de lecture. Le pipeline de connexion
    /// pilote ceci afin que le jeton d’arrêt de l’écouteur atteigne les lectures
    /// disponibles en temps borné.
    async fn read_cancellable(
        &mut self,
        buf: &mut List<Byte>,
        token: &CancellationToken,
    ) -> Result<Result<Int, IoError>, CancellationError>;

    /// Effectue une tentative d’écriture et signale le nombre d’octets acceptés.
    async fn write_async(&mut self, buf: &List<Byte>) -> Result<Int, IoError>;

    /// Prend possession d’une trame et renvoie un succès une fois chaque octet écrit.
    async fn write_frame(&mut self, bytes: List<Byte>) -> Result<(), IoError>;

    /// Demi-fermeture de la direction d’écriture. Sans effet autorisé pour les
    /// transports dépourvus de fermeture significative (boucle locale vsock, simulacres en mémoire).
    async fn shutdown_write(&mut self) -> Result<(), IoError>;
};
```

Les implémenteurs **doivent** être sensibles à l’annulation sur `read_cancellable` — c’est ce qui permet au jeton d’arrêt de l’écouteur d’atteindre les lectures disponibles en temps borné.

`write_async` et `write_frame` **peuvent** ignorer l’annulation — les réponses devraient achever leur écriture une fois démarrées. La phase d’arrêt brutal de la fermeture gracieuse constitue la soupape de sécurité pour les écritures bloquées.

## Échéances de phase et `WeftReadFuture` {#phase-deadlines-and-weftreadfuture}

Aux côtés de `WeftTransport`, `core.net.weft.transport` fournit des primitives explicites d’interrogation sensibles aux échéances et annulables :

```verum
// Implémente `Display` et `Debug`.
public type WeftReadError is
    | Io(IoError)
    | Cancelled(CancellationError)
    | TimedOut;

public fn read_deadline(ms: Int) -> Maybe<Instant>;
public fn read_deadline_elapsed(deadline: Maybe<Instant>, now: Instant) -> Bool;

// Les quatre champs sont privés ; construisez via `read_until(...)`.
// Implémente `Future<Output = Result<Int, WeftReadError>>`.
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

`read_deadline(ms)` convertit un budget positif en millisecondes en un `Instant` monotone absolu (`0` ou les valeurs négatives renvoient `Maybe.None`, désactivant le budget). Construire `WeftReadFuture` via `read_until` n’effectue aucune E/S. À chaque `poll`, il vérifie d’abord `token.throw_if_cancelled()`, puis `read_deadline_elapsed(deadline, Instant.now())`, et seulement ensuite invoque `poll_transport_read` — ainsi l’annulation prévaut si elle coïncide avec la disponibilité ou l’expiration de l’échéance. `transport_read_cancellable` adapte `read_until` avec `Maybe.None` à la forme imbriquée `Result<Result<Int, IoError>, CancellationError>`.

## Implémentation pour `TcpStream` {#blanket-impl-for-tcpstream}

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

Définir le protocole séparément de `core.net.tcp` permet à `TcpStream` d’adopter `WeftTransport` via une implémentation concrète tout en offrant aux adaptateurs TLS et aux transports personnalisés un point de liaison unique.

## Autres implémenteurs {#other-implementors}

| Type | Module | Remarques |
|---|---|---|
| `TcpStream` | `core.net.tcp` | Implémentation concrète dans `core.net.weft.transport`. |
| `TlsTransport` | `core.net.weft.tls` | Expose un `TlsStream` établi aux exécuteurs HTTP et WebSocket. |
| Transports personnalisés / simulacres | Code utilisateur ou de test | Tout type implémentant `WeftTransport` (tel qu’un tube en mémoire pour les tests) fonctionne avec `serve_http1` et `WsSession`. |

Les implémentations de `WeftTransport` pour les sockets de domaine Unix (`UnixStream`), vsock et les flux bidirectionnels QUIC ne sont pas incluses dans `core.net.weft`.

## Tampons typés en octets {#byte-typed-buffers}

`WeftTransport` passe `List<Byte>` de bout en bout à travers `poll_transport_read`, `read_cancellable`, `write_async` et `write_frame`, correspondant directement à `AsyncRead` et `AsyncWrite` sans aucune conversion d’élément par `.await`.

## Contrat d’annulation {#cancellation-contract}

Dans `read_cancellable`, le `Result<_, CancellationError>` externe porte l’annulation : lorsque le jeton se déclenche, `WeftReadFuture.poll` renvoie `Poll.Ready(Result.Err(WeftReadError.Cancelled(reason)))` et `transport_read_cancellable` projette cela vers `Result.Err(reason)`. Le `Result<Int, IoError>` interne porte l’issue normale de lecture : octets lus ou erreur d’E/S, `0` indiquant une fin de flux (EOF) / fermeture propre.

Entre deux interrogations en attente, `WeftReadFuture` réveille le `Waker` de l’appelant afin que l’annulation et les échéances de phase restent observables sous interrogation coopérative même si un événement de disponibilité du transport n’arrive pas ; cette ré-interrogation coopérative n’est pas un réveil de réacteur en attente et ne garantit pas une latence de réveil particulière.

`write_async` et `write_frame` n’exposent pas de canal d’annulation externe — une fois que le runtime remet un tampon au noyau, le rétracter engendre des courses critiques. Lorsqu’une écriture doit être interrompue pendant un arrêt brutal, l’écouteur appelle `shutdown_write` pour fermer à moitié la socket afin que les écritures suivantes échouent et que la tâche de connexion puisse se terminer.

## Limitations connues {#known-limitations}

- Les adaptateurs intégrés `WeftTransport` pour les sockets de domaine Unix, vsock et les flux bidirectionnels QUIC ne sont pas inclus dans `core.net.weft`.
- `WeftReadFuture` repose sur la ré-interrogation coopérative plutôt que sur des réveils de réacteur parqués lors de la vérification des échéances et de l’annulation entre des lectures en attente.

## Documentation connexe {#related-documentation}

- [Connexion — pipeline HTTP/1.1](./connection)
- [TLS](../tls/)
- [Écouteur](./listener)

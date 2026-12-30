---
sidebar_position: 5
title: Listener — boucle d’acceptation, arrêt en deux phases, SO_REUSEPORT
description: Écouteur TCP avec boucle d’acceptation partagée, protocole ConnectionRunner pour HTTP/1.1 en clair et variantes TLS, drainage progressif et arrêt brutal, isolation des tâches par connexion, application du budget de concurrence.
status: partial
status_detail: "core-tests/net/weft/listener réussit sous l'interpréteur en couvrant les constructeurs de ListenerConfig, la libération RAII à la destruction de ConnectionLimiter et les plafonds de PerIpLimiter ; le service complet sur sockets natifs et l'arrêt gracieux nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/net/weft/listener"
canonicalSha256: "3fe75b77d41f3cd1"
slug: "/fr/docs/stdlib/net/weft/listener"
---

# `core.net.weft.listener` {#core-net-weft-listener}

L’écouteur gère le cycle de vie bind / accept. Le comportement par
connexion est enfichable via le protocole `ConnectionRunner`, de sorte
qu’une seule et même boucle d’acceptation pilote les variantes TCP en clair
(`Server<H>.serve()`), avec terminaison TLS (`Server<H>.serve_tls(tls)` via
`TlsHttp1Runner<H>`) et HTTP/2 en texte clair avec connaissance préalable
(`Server<H>.serve_h2c(limits)` via `Http2cRunner<H>`) sans duplication de code.

Source : `core/net/weft/listener.vr`.

## Démarrage rapide {#quick-start}

Configurez une `ListenerConfig` avec un délai de grâce de drainage progressif, `SO_REUSEPORT` et des limites de concurrence par IP :

```verum
mount core.net.weft.listener.{ListenerConfig};

fn main() {
    let cfg = ListenerConfig.default()
        .with_drain_grace_ms(15_000)
        .with_reuseport(true)
        .with_per_ip_max(50);
    assert_eq(cfg.max_connections(), 10_000);
    print(f"weft listener ok: max_conn={cfg.max_connections()}\n");
}
```

## Résumé de l’API {#api-summary}

| Symbole | Rôle | Comportement clé |
|---|---|---|
| `ListenerConfig` | Configuration de boucle d’acceptation et de vidange | `default()` fixe 10 000 connexions max, 30 s de grâce de drainage, et 100 par IP ; les constructeurs `with_drain_grace_ms`, `with_reuseport`, `with_per_ip_max` et `with_io_uring_strategy` affinent ces paramètres. |
| `ConnectionRunner` | Protocole enfichable par connexion | `run(&self, stream, peer)` pilote les connexions acceptées ; `refuse_overloaded(&self, stream)` rejette les connexions lorsque les budgets sont épuisés. |
| `PlainHttp1Runner<H>` / `TlsHttp1Runner<H>` / `Http2cRunner<H>` | Exécuteurs de protocole intégrés | HTTP/1.1 en texte clair (lance un rédacteur `503` borné à 1 s en cas de surcharge), HTTP/1.1 avec terminaison TLS et ébauche h2c avec connaissance préalable (renvoie actuellement `501 Not Implemented`). |
| `ConnectionLimiter` / `affine ConnectionTicket` / `PerIpLimiter` | Primitives de budget de concurrence | Compteurs globaux et par IP de connexions actives avec libération RAII lors de la destruction. |

:::caution{title="Couverture de l’écouteur et de l’arrêt"}

Des contrôles ciblés dans l’interpréteur et en natif préservent les valeurs
stockées via `Shared<AtomicBool>` et `Shared<AtomicInt>`. Ces vérifications
atomiques n’établissent pas un cycle de vie complet de l’écouteur, de
l’annulation ou de l’arrêt.

Les contrôles HTTP de l’interpréteur couvrent les réponses binaires, les
échéances d’en-tête et l’annulation avant lecture. La durée de vie des
gardes de mutex reste incomplète, et la propagation de l’annulation en
natif ainsi que le service de bout en bout exigent une validation distincte.
Considérez les API ci-dessous comme des contrats soumis à ces limites ; voir
[couverture des backends asynchrones](/fr/docs/stdlib/async#backend-coverage) et
[durée de vie des gardes](/fr/docs/language/async-concurrency#mutex-rwlock).
:::

## `ListenerConfig` {#listenerconfig}

`ListenerConfig.default()` utilise une limite de 10 000 connexions, les
paramètres de connexion HTTP/1 par défaut, un délai de grâce de drainage
de 30 secondes et une limite de 100 par IP. `max_connections()` lit la
limite de connexions configurée.

Sur un `WeftApp`, `with_max_connections(n)`, `with_connection_config(cfg)` et
`with_listener_config(cfg)` configurent les budgets de connexion et les
paramètres par connexion (`listener_config()` emprunte la configuration
résultante). Sur `ListenerConfig`, `with_drain_grace_ms`, `with_reuseport`,
`with_per_ip_max` et `with_io_uring_strategy` configurent l’arrêt progressif,
le partage de port, les limites par pair et la sélection de la stratégie
d’acceptation sous Linux.

## `ConnectionRunner` — stratégie enfichable par connexion {#connectionrunner-pluggable-per-connection-strategy}

```verum
public type ConnectionRunner is protocol {
    /// Pilote une connexion acceptée jusqu’à son achèvement. Possède le flux.
    async fn run(&self, stream: TcpStream, peer: SocketAddr);

    /// Refuse une connexion car le budget au niveau de l’écouteur est
    /// épuisé. Invoqué de manière synchrone dans la boucle d’acceptation ;
    /// s’exécute sur la tâche d’acceptation, et non sur une tâche lancée.
    async fn refuse_overloaded(&self, stream: TcpStream);
};
```

Les implémenteurs décident :

- s’il faut envelopper le socket dans TLS ou tout autre transport,
- quel protocole parler (HTTP/1.1, HTTP/2 via ALPN, WebSocket),
- quoi répondre à un client refusé pour surcharge.

Deux implémenteurs HTTP/1.1 sont fournis dans la bibliothèque standard :

- `PlainHttp1Runner<H>` — HTTP/1.1 en texte clair, refuse la surcharge avec
  une réponse minimale `503 Service Unavailable`.
- `TlsHttp1Runner<H>` — enveloppe le flux dans TLS avant HTTP/1.1,
  ferme silencieusement les sockets en surcharge (ne peut pas parler en clair).

Plus `Http2cRunner<H>` pour les connexions HTTP/2 en texte clair avec
connaissance préalable (lit directement le préambule client HTTP/2 de 24 octets ;
actuellement une ébauche répondant `501 Not Implemented` sans distribuer à
`app`).

### `PlainHttp1Runner<H>` {#plainhttp1runner}

```verum
public type PlainHttp1Runner<H> is {
    app: Shared<H>,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    connection_cfg: ConnectionConfig,
};

implement<H: Handler + Send + Sync + 'static> PlainHttp1Runner<H> {
    public fn new(
        app: Shared<H>,
        token: CancellationToken,
        draining: Shared<AtomicBool>,
        connection_cfg: ConnectionConfig,
    ) -> PlainHttp1Runner<H>;
}
```

`PlainHttp1Runner<H>` implémente `ConnectionRunner`, `Clone` et (pour
`H: Send + Sync`) `Send` et `Sync`. `run` appelle `serve_http1` depuis
`core.net.weft.connection`. `refuse_overloaded` lance une tâche détachée avec
un délai d’expiration de 1 000 ms pour écrire une réponse fixe
`503 Service Unavailable` sans bloquer les nouvelles acceptations.

## `accept_loop` — cœur partagé de chaque variante de serveur Weft {#acceptloop-shared-core-for-every-weft-server-variant}

```verum
public async fn accept_loop<R: ConnectionRunner + Clone + Send + Sync + 'static>(
    listener: TcpListener,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    runner: R,
) -> Result<(), Text>;
```

Générique sur le runner — polymorphisme à coût nul par monomorphisation,
aucun objet de protocole alloué sur le tas sur le chemin critique. La boucle :

1. Vérifie le jeton d’annulation ; s’interrompt s’il est annulé.
2. Vérifie le drapeau `draining` ; s’interrompt si le drainage a été demandé.
3. Appelle `listener.accept_cancellable(&token)`. En cas d’erreur autre que
   l’annulation (`EMFILE`, etc.), attend 10 ms avant de réessayer.
4. En cas de succès, la boucle d’acceptation recherche le pair dans sa propre
   table et acquiert un emplacement par pair, puis un emplacement de connexion
   global. Une connexion refusée est transmise à `runner.refuse_overloaded`.
5. La tâche de connexion reçoit son ticket et un runner qui partage le
   gestionnaire. La libération du ticket relâche les compteurs. La table des
   pairs reste dans la boucle d’acceptation.

Après la sortie de la boucle, elle procède au drainage : attend que les
connexions en cours s’achèvent jusqu’à `drain_grace_ms` (par scrutation,
intervalle de 50 ms).

## `Server<H>` — serveur HTTP/1.1 TCP en clair {#server-plain-tcp-http-1-1-server}

```verum
public type Server<H> is {
    listener: TcpListener,
    app: Shared<H>,
    config: ListenerConfig,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
};

implement<H: Handler + Send + Sync + 'static> Server<H> {
    /// Lie un écouteur TCP et l’enveloppe avec le gestionnaire donné.
    /// Respecte config.reuseport.
    public fn bind(addr: Text, app: H, config: ListenerConfig)
        -> Result<Server<H>, Text>

    public fn local_addr(&self) -> Result<SocketAddr, Text>
    public fn shutdown_token(&self) -> CancellationToken
    public fn drain_handle(&self) -> Shared<AtomicBool>

    /// Drainage progressif : cesse d’accepter de nouvelles connexions et signale
    /// aux connexions keep-alive d’apposer `Connection: close` ensuite.
    public fn begin_drain(&self)

    /// Arrêt complet : drainage suivi de l’annulation du jeton. Les gestionnaires
    /// en cours voient l’annulation à leur prochain point d’attente.
    public fn shutdown(&self)

    /// Exécute HTTP/1.1 en texte clair jusqu’à ce que le jeton soit déclenché ou que l’écouteur soit drainé.
    public async fn serve(self) -> Result<(), Text>

    /// Exécute HTTP/1.1 avec terminaison TLS à l’aide de `TlsHttp1Runner<H>`.
    public async fn serve_tls(self, tls: TlsConfig) -> Result<(), Text>

    /// Exécute HTTP/2 en texte clair avec connaissance préalable à l’aide de `Http2cRunner<H>`.
    public async fn serve_h2c(self, limits: Http2Limits) -> Result<(), Text>
}
```

## Connexions WebSocket {#websocket-connections}

`WsServer.bind(addr, handler, listener_cfg, ws_cfg)` prend possession d’un
seul gestionnaire. Chaque connexion acceptée transmet sa propre `WsSession`
à la méthode `on_connect` de ce gestionnaire. Un compteur stocké dans le
gestionnaire observe donc chaque session servie par ce serveur. Le type
du gestionnaire doit implémenter `WsHandler`, `Send` et `Sync`, et satisfaire
`'static`. Il peut contenir un état qui n’implémente pas `Clone`.

## Arrêt en deux phases {#two-phase-shutdown}

Étape 1 — `begin_drain()` :

- Le drapeau `draining` passe à `true`.
- La boucle d’acceptation vérifie le drapeau au début de chaque itération
  et s’interrompt.
- Les connexions keep-alive existantes détectent le drapeau sur leur
  prochain message HTTP/1.1 et apposent `Connection: close` sur la réponse,
  afin que le client se déconnecte proprement après un dernier aller-retour.

Étape 2 — `shutdown()` :

- Appelle `begin_drain()`.
- Annule le jeton d’annulation.
- Les tâches de connexion déjà en cours d’exécution observent l’annulation à
  leur prochain point `.await` sensible à l’annulation via le jeton d’écouteur
  cloné.
- Après scrutation pendant au plus `drain_grace_ms` (par intervalles de 50 ms),
  `accept_loop` renvoie `Result.Ok(())` même si des tâches de connexion
  détachées ne se sont pas encore terminées.

Les deux phases offrent aux opérateurs un choix : un drainage en douceur
(aucune nouvelle connexion, terminer les connexions en cours) contre un
arrêt brutal (tout annuler après un délai de grâce).

## Basculement bleu/vert `SO_REUSEPORT` {#soreuseport-blue-green-handoff}

Lorsqu’il est configuré avec `.with_reuseport(true)` (`ListenerConfig.reuseport`
est privé), `ListenerConfig.bind_listener` effectue la liaison via
`TcpListener.bind_reuseport`,
permettant à plusieurs processus de se lier au même port. Schéma :

1. Le nouveau processus démarre avec `reuseport: true`. L’ancien et le
   nouveau processus acceptent simultanément.
2. Le nouveau processus s’annonce prêt, l’ancien processus commence le drainage.
3. Une fois que l’ancien processus a drainé toutes les connexions en cours, il se termine.
4. Le nouveau processus possède désormais le port.

Aucune connexion perdue, aucune interruption de l’écouteur.

Pour QUIC / UDP, le schéma analogue utilise un routeur d’identifiants de
connexion eBPF afin que les connexions QUIC existantes continuent d’atterrir
sur l’ancien processus tandis que les nouvelles vont vers le nouveau. Ce
routage d’identifiants de connexion eBPF pour QUIC n’est pas encore implémenté.

## Propagation de l’annulation {#cancellation-propagation}

La durée de vie d’une connexion est bornée par :

- le jeton d’annulation au niveau de l’écouteur (`shutdown()`),
- le `ConnectionConfig.idle_deadline_ms` par connexion appliqué par `read_until` dans `serve_http1`,
- `TimeoutLayer.ms(N)` par requête,
- les erreurs au niveau du protocole (RST, GOAWAY).

Le jeton de l’écouteur est cloné dans chaque tâche de connexion lancée.
Lorsque le jeton au niveau de l’écouteur est annulé, chaque connexion en
cours le voit à son prochain `.await` — `read_cancellable`,
`write_cancellable`, réceptions sur canal, attentes de temporisation — tous
vérifient le jeton. Ce sont les frontières de propagation prévues ; la
correction complète de l’arrêt et du nettoyage en natif reste soumise aux
limites de couverture ci-dessus.

## Limitations connues {#known-limitations}

- Les contrôles HTTP atomiques et de l’interpréteur n’établissent pas la correction complète du service ou de l’arrêt en natif (voir l’avertissement ci-dessus).
- L’acceptation multi-shot `io_uring`, les tampons fixes enregistrés et l’envoi sans copie nécessitent des intrinsèques noyau supplémentaires sous Linux.
- Le routage d’identifiants de connexion eBPF pour les redémarrages bleu/vert sans perte de UDP/QUIC n’est pas implémenté.

## Documentation connexe {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — pipeline HTTP/1.1](./connection)
- [WeftApp](./overview)

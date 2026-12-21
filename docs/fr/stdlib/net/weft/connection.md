---
sidebar_position: 8
title: Connexion — pipeline HTTP/1.1
description: Boucle keep-alive HTTP/1.1 par connexion avec encodage de transfert en morceaux, plafond de taille de charge utile, négociation de fermeture sensible à la vidange et annulation à chaque lecture.
locale: "fr"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "a66b8fe7b0078ffc"
slug: "/fr/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Pipeline HTTP/1.1 par connexion. Une tâche lancée pilote un unique flux
TCP / TLS / vsock / UDS à travers la boucle keep-alive jusqu'à ce que le
client ferme, que l'écouteur se vidange ou que le jeton d'annulation se
déclenche.

Source : `core/net/weft/connection.vr`.

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    max_request_size: Int,           // défaut 1 MiB
    read_buffer_capacity: Int,       // défaut 16 KiB
    keep_alive: Bool,                // défaut true
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
        }
    }
}
```

Les surcharges au niveau de l'écouteur transitent par `ListenerConfig.connection`.

## `serve_http1` — le point d'entrée du pipeline {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    config: ConnectionConfig,
) -> Result<(), ConnError>;
```

L'exécuteur possède le gestionnaire pendant toute la durée de la connexion.
La boucle HTTP/1.1 emprunte ce gestionnaire pour chaque requête.

Comportement :

1. **Vérification du jeton** au début de chaque itération de la boucle. S'il est
   annulé, renvoie `Err(Cancelled)`.
2. **Vérification de vidange** — si le drapeau `draining` au niveau de
   l'écouteur est positionné, la réponse à venir est marquée
   `Connection: close` et la boucle se termine après le message.
3. **Lecture de la requête** — accumule des octets jusqu'à ce que l'analyseur
   déclare `Done { consumed, body_len, body_start }` ou `Error`.
4. **Horodatage du temps de séjour** — enregistre `x-weft-submitted-at` (ms)
   afin que la couche d'admission CoDel puisse calculer le temps de mise en file
   en aval. Toute valeur fournie par le client est préservée sous
   `x-weft-submitted-at-client` pour détecter les tentatives d'injection.
5. **Lecture du corps** — `content-length` ou encodage en morceaux (chunked).
   Plafond strict à `max_request_size`. Toute troncature renvoie 413.
6. **Distribution** à `app.handle(request)`. Succès ou erreur rendue via
   `IntoResponse`.
7. **Marquage** de `Connection: keep-alive` ou `Connection: close` sur la
   réponse selon la version HTTP, l'en-tête `Connection` de la requête, la
   configuration du serveur et l'état de vidange.
8. **Écriture de la réponse** — tolérante aux écritures partielles ; réessaie
   jusqu'à ce que le tampon soit entièrement vidé. Les erreurs d'E/S renvoient
   `Err(Io)`.
9. **Boucler ou retourner** — `KeepAlive.Continue` maintient la connexion ;
   `KeepAlive.Close` quitte.

## `ConnError` — erreurs typées de boucle de connexion {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // l'erreur typée, pas Text
    | Parse(ParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // protection slowloris
    | HandlerError(WeftError);
```

Celles-ci n'atteignent jamais le client sous forme d'octets sur le fil — ce
sont des classifications internes pour la journalisation et les métriques. La
réponse sur le fil a déjà été écrite (ou n'a pas pu l'être) au moment où
l'erreur remonte.

## Horodatage du temps de séjour {#sojourn-time-stamping}

L'estampille est un horodatage en millisecondes capturé au moment où
l'écouteur commence à lire la requête. La couche CoDel le lit et calcule
`now - stamp` pour obtenir le temps en file. Si le temps de séjour p95 dépasse
`target` (100 ms par défaut) pendant 5 secondes d'affilée, la couche rétrécit
la limite de concurrence — FQ-CoDel au niveau de la couche applicative.

L'estampille est également utile pour le traçage : la durée entre l'acceptation
et le début du gestionnaire donne la profondeur de file sans instrumenter
chaque couche intermédiaire.

## Encodage de transfert en morceaux {#chunked-transfer-encoding}

Le décodage des morceaux en entrée passe par `ChunkedDecoder` depuis
`core.net.http_parser`. Le décodeur reçoit des tranches du tampon accumulé et
émet :

- `ChunkOutput { consumed, data_start, data_len }` pour la charge utile de
  chaque morceau (la connexion ajoute `data_len` octets au tampon de sortie
  du corps) ;
- `ChunkEnd { consumed }` après le morceau de longueur nulle et le terminateur
  d'en-têtes de fin. Le décompte inclut la ligne vide finale.
- `ChunkNeedMore` lorsqu'il faut davantage d'octets (la connexion lit davantage
  depuis le flux et réalimente) ;
- `ChunkErr(error)` en cas de violation du protocole — la connexion écrit une
  réponse 400 et renvoie l'erreur.

Le plafond strict sur la taille totale du corps décodé est `max_request_size`.
Un client malveillant ou défectueux ne peut pas épuiser la mémoire en envoyant
des morceaux indéfiniment.

Le découpage en morceaux en sortie (streaming de réponse côté serveur) est
actuellement un flux à `content-length` fixe ; le streaming de réponses en morceaux
n'est pas encore implémenté.

## Décision keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Règles :

- Si la configuration du serveur désactive keep-alive ou que l'écouteur est en
  cours de vidange, renvoie `false`.
- Pour HTTP/1.1 : keep-alive **sauf si** le client a envoyé
  `Connection: close`.
- Pour HTTP/1.0 : keep-alive **uniquement si** le client a envoyé
  `Connection: keep-alive`.
- Pour les autres versions : pas de keep-alive (HTTP/2 / HTTP/3 utilisent leur
  propre multiplexage ; ce chemin ne devrait pas être atteint).

La comparaison s'effectue par `eq_ignore_case` ASCII rapide sur la valeur
empruntée — aucune nouvelle allocation de `Text` par requête.

## Propagation de l'annulation {#cancellation-propagation}

Chaque `read_cancellable` et `write_response` vérifie le jeton d'annulation.
Le déroulement :

1. `accept_loop` clone le jeton au niveau de l'écouteur dans la tâche lancée.
2. `serve_http1` interroge le jeton au début de chaque itération de boucle.
3. Dans `read_cancellable`, le moteur d'exécution enregistre un gestionnaire
   d'annulation qui annule l'appel système noyau `recv` disponible.
4. Les points `await` du gestionnaire peuvent aussi voir le même jeton propagé
   via `provide CancellationToken = ...`.

Résultat : lorsqu'un arrêt est demandé, chaque connexion disponible voit
l'annulation dans le délai `idle_timeout` de la prochaine lecture, ou plus tôt
si une écriture est en cours. Il n'existe aucune échéance permettant à un
client lent de maintenir une connexion en vie après l'arrêt.

## Statut {#status}

- **Implémentation** : complète (keep-alive, entrée en morceaux, sensible à la
  vidange, application du 413, annulation de bout en bout).
- **Conformité** : couverte par les tests `hello_world`,
  `slow_loris_pool_exhaustion` et `graceful_shutdown`.
- **Phase** : 1 + 2 closes.
- **Hors périmètre pour la version actuelle** : sortie en morceaux (streaming
  côté serveur), pipelining HTTP/1.1 (plusieurs requêtes en vol sur une même
  connexion), mécanisme hors bande de mise à niveau HTTP (par ex., la mise à
  niveau WebSocket est gérée par un `WsRunner` distinct).

## Documentation connexe {#related-documentation}

- [Écouteur](./listener)
- [Transport](./transport)
- [TLS](../tls/)

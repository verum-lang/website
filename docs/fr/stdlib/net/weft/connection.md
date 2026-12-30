---
sidebar_position: 8
title: Connexion — pipeline HTTP/1.1
description: Boucle keep-alive HTTP/1.1 par connexion avec décodage d’entrée en morceaux, échéances de phase, plafond de taille de charge utile, négociation de fermeture sensible à la vidange et annulation à chaque lecture.
status: partial
status_detail: "core-tests/net/weft/connection réussit sous l'interpréteur en couvrant les valeurs par défaut et le clonage de ConnectionConfig ainsi que les variantes de ConnError ; le service HTTP/1.1 de bout en bout et la parité AOT native nécessitent une validation distincte."
locale: "fr"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/fr/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

Pipeline HTTP/1.1 par connexion. Une tâche lancée pilote un unique flux
`WeftTransport` (TCP brut, TCP encapsulé dans TLS ou un transport personnalisé)
à travers la boucle keep-alive tant que des requêtes arrivent, et s'arrête
lorsque le client ferme la connexion, que l'écouteur se vidange, qu'une
échéance expire ou que le jeton d'annulation se déclenche.

Source : `core/net/weft/connection.vr`.

## Démarrage rapide {#quick-start}

Créez une configuration HTTP/1.1 par connexion utilisant les limites standard et les échéances de phase :

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## Résumé de l’API {#api-summary}

| Symbole | Rôle | Comportement clé |
|---|---|---|
| `ConnectionConfig` | Limites et échéances par connexion | `default()` fixe une requête max de 1 Mio, un tampon de lecture de 16 Kio, keep-alive activé, et des échéances de 5 s pour les en-têtes / 30 s pour le corps / 60 s d’inactivité ; `with_pool` et `with_arena_pool` activent l’utilisation de pools de tranches/arènes. |
| `serve_http1<T, S>(...)` | Boucle de pipeline keep-alive HTTP/1.1 | Vérifie `CancellationToken` et le drapeau `draining` de l’écouteur à chaque tour, applique les échéances de phase, horodate `x-weft-submitted-at` et invoque le `Handler`. |
| `ConnError` | TAD typé d’échec de connexion | Distingue `Cancelled`, `ReadTimeout` (`408`), `TooLarge` (`413`), une syntaxe filaire mal formée (`Parse`) et les erreurs d’E/S de transport ; implémente `Display`, `Debug`, `PartialEq`, `Eq`. |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // défaut 1 MiB
    public read_buffer_capacity: Int,       // défaut 16 KiB
    public keep_alive: Bool,                // défaut true
    public header_deadline_ms: Int,         // défaut 5_000 (0 désactive)
    public body_deadline_ms: Int,           // défaut 30_000 (0 désactive)
    public idle_deadline_ms: Int,           // défaut 60_000 (0 désactive)
    pool: Maybe<Shared<BufferPool>>,        // privé ; défaut Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // privé ; défaut Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` implémente `Clone`. Les surcharges au niveau de
l'application transitent par `WeftApp.with_connection_config(cfg)`
(`ListenerConfig.connection` est privé et `ListenerConfig.with_connection_config`
est `public(in core.net.weft)`). Activer `with_pool` loue un créneau
`BufferHandle` par message et recopie les lectures entrantes dans ce bloc ;
activer `with_arena_pool` loue un `ArenaLease` par requête dont l'arène est
réinitialisée à la libération.

## `serve_http1` — le point d'entrée du pipeline {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

L'exécuteur possède le gestionnaire pendant toute la durée de la connexion.
La boucle HTTP/1.1 emprunte ce gestionnaire pour chaque requête.

Comportement :

1. **Vérification du jeton** au début de chaque itération de la boucle. S'il est
   annulé, renvoie `Result.Err(ConnError.Cancelled)`.
2. **Vérification de vidange** — si le drapeau `draining` au niveau de
   l'écouteur est positionné, le mode keep-alive est désactivé pour le message
   suivant afin que la réponse soit marquée `Connection: close` et que la
   boucle se termine après son écriture.
3. **Lecture de la requête** — accumule les octets via `read_until` avec
   l'échéance de phase active (`header_deadline_ms` sur la première requête ;
   `idle_deadline_ms` avant le premier octet des requêtes keep-alive suivantes,
   puis bascule sur `header_deadline_ms` dès le premier octet) et alimente
   `HttpParser` pour obtenir
   `ParseProgress.Done { consumed, body_len, body_start }` ou
   `ParseProgress.Error` (les erreurs d'analyse d'en-tête renvoient
   `ConnError.Parse(e)` directement sans écrire de réponse `400`). Dépasser
   `max_request_size` renvoie `413` (`ConnError.TooLarge`) ; l'expiration d'une
   échéance renvoie `408` (`ConnError.ReadTimeout`).
4. **Horodatage du temps de séjour** — enregistre `x-weft-submitted-at` (ms)
   afin que la couche d'admission CoDel puisse calculer le temps de mise en file
   en aval. Toute valeur fournie par le client est préservée sous
   `x-weft-submitted-at-client` pour détecter les tentatives d'injection.
5. **Lecture du corps** — `content-length` ou encodage en morceaux (chunked)
   sous `body_deadline_ms`. Plafond strict à `max_request_size`. Les corps
   trop volumineux renvoient `413` (`ConnError.TooLarge`), les morceaux mal
   formés renvoient `400` (`ConnError.Parse`) et les dépassements de délai du
   corps renvoient `408` (`ConnError.ReadTimeout`).
6. **Distribution** à `app.handle(request)` à l'intérieur d'une barrière de
   panique `try ... recover`. Les erreurs du gestionnaire sont rendues via
   `IntoResponse` ; une panique du gestionnaire produit un code générique
   `500 Internal Server Error` avec `Connection: close` sans renvoyer la
   charge utile de la panique.
7. **Marquage** de `Connection: keep-alive` ou `Connection: close` sur la
   réponse selon la version HTTP, l'en-tête `Connection` de la requête, la
   configuration du serveur, la récupération de panique et l'état de vidange.
8. **Écriture de la réponse** — sérialise la trame de réponse dans `List<Byte>`
   et l'envoie via `stream.write_frame(out).await`. Les erreurs d'E/S renvoient
   `Result.Err(ConnError.IoFailed(e))`.
9. **Boucler ou retourner** — la décision interne de keep-alive poursuit vers
   la requête suivante ou quitte proprement avec `Result.Ok(())`.

## `ConnError` — erreurs typées de boucle de connexion {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // l'erreur typée, pas Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // protection slowloris
    | HandlerError(WeftError);
```

`ConnError` implémente `Display`, `Debug`, `PartialEq` et `Eq`. Ces variantes
n'atteignent jamais le client sous forme d'octets sur le fil — ce sont des
classifications internes pour la journalisation et les métriques. La réponse
sur le fil a déjà été écrite (ou n'a pas pu l'être) au moment où l'erreur
remonte.

## Horodatage du temps de séjour {#sojourn-time-stamping}

L'estampille est un horodatage en millisecondes capturé au moment où la
connexion commence à lire la requête. `CoDelLayer` (`core.net.weft.backpressure`)
lit `x-weft-submitted-at` et calcule `now - stamp` comme temps de séjour de la
requête. Lorsque le temps de séjour minimal observé sur une fenêtre glissante
`interval_ms` (`100` ms par défaut) dépasse `target_ms` (`5` ms par défaut),
CoDel passe en mode rejet et rejette les requêtes excédentaires avec
`WeftError.Overloaded`.

L'estampille est également utile pour le traçage : la durée entre l'acceptation
et le début du gestionnaire donne la profondeur de file sans instrumenter les
couches intermédiaires.

## Encodage de transfert en morceaux {#chunked-transfer-encoding}

Le décodage des morceaux en entrée passe par `ChunkedDecoder` depuis
`core.net.http_parser`. Le décodeur reçoit des tranches du tampon accumulé et
émet des variantes `ChunkProgress` :

- `ChunkOutput { consumed, data_start, data_len }` pour la charge utile de
  chaque morceau (la connexion ajoute `data_len` octets au tampon de sortie
  du corps) ;
- `ChunkEnd { consumed }` après le morceau de longueur nulle et le terminateur
  d'en-têtes de fin. Le décompte inclut la ligne vide finale.
- `ChunkNeedMore` lorsqu'il faut davantage d'octets (la connexion lit davantage
  depuis le flux et réalimente) ;
- `ChunkErr(error)` en cas de violation du protocole — la connexion écrit une
  réponse 400 et renvoie `ConnError.Parse(error)`.

Le plafond strict sur la taille totale du corps décodé est `max_request_size`.
Un client malveillant ou défectueux ne peut pas épuiser la mémoire en envoyant
des morceaux indéfiniment.

Les réponses côté serveur utilisent un cadrage à longueur de contenu fixe ; le
streaming de réponses en morceaux est indisponible.

## Décision keep-alive {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

Règles :

- Si la configuration du serveur désactive keep-alive ou que l'écouteur se
  vidange, renvoie `false`.
- Pour HTTP/1.1 : keep-alive **sauf si** le client a envoyé
  `Connection: close`.
- Pour HTTP/1.0 : keep-alive **uniquement si** le client a envoyé
  `Connection: keep-alive`.
- Pour les autres versions : pas de keep-alive (HTTP/2 / HTTP/3 utilisent leur
  propre multiplexage ; ce chemin ne devrait pas être atteint).

La comparaison s'effectue par `eq_ignore_case` ASCII rapide sur la valeur
empruntée — aucune nouvelle allocation de `Text` par requête.

## Propagation de l'annulation {#cancellation-propagation}

Chaque lecture d'en-tête et de corps utilise `read_until` avec le
`CancellationToken` de la connexion et l'échéance de phase active. Le
déroulement :

1. `accept_loop` clone le jeton au niveau de l'écouteur dans la tâche lancée.
2. `serve_http1` vérifie `token.is_cancelled()` au début de chaque itération de
   la boucle.
3. Dans `read_until`, chaque sondage vérifie `token.throw_if_cancelled()` et
   l'échéance de phase avant d'appeler `poll_transport_read`.
4. Les points `await` du gestionnaire peuvent également observer le même jeton
   lorsqu'il est propagé via `provide CancellationToken = ...`.

Lorsqu'un arrêt est demandé, chaque connexion inactive ou en lecture observe
l'annulation lors de son prochain sondage ou dans le délai
`idle_deadline_ms` / `header_deadline_ms`, tandis qu'un `write_frame` actif
achève la transmission de sa réponse sauf si le transport échoue ou est
demi-fermé.

## Limitations connues {#known-limitations}

- Les réponses côté serveur utilisent un cadrage fixe `Content-Length` ; le streaming de réponses en morceaux n'est pas implémenté dans `serve_http1`.
- Le pipelining de requêtes HTTP/1.1 (plusieurs requêtes en vol simultanément sur un même flux TCP) n'est pas pris en charge.
- Les mises à niveau de protocole HTTP (telles que WebSocket) sont gérées séparément par `WsServer` plutôt que mises à niveau sur place depuis `serve_http1`.

## Documentation connexe {#related-documentation}

- [Écouteur](./listener)
- [Transport](./transport)
- [TLS](../tls/)

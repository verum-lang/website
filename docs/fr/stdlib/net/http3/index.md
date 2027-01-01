---
sidebar_position: 1
title: "core.net.h3 & core.net.http3 — HTTP/3 + QPACK"
description: "HTTP/3 (RFC 9114), QPACK (RFC 9204), priorités extensibles (RFC 9218), server push, streaming et WebTransport sur QUIC en pur Verum."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur toutes les suites HTTP/3 et QPACK : core.net.h3.error et core.net.http3.qpack sont stables, et les suites parapluie net/h3 et net/http3 ainsi que h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} et http3/{client, error, frame, server} disposent d'une couverture partielle ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/fr/docs/stdlib/net/http3"
---

# `core.net.h3` & `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

La pile HTTP/3 en pur Verum de Verum (**Anneau 5 — domaine** dans
`core/rings.toml`) implémente HTTP/3, la compression d’en-têtes QPACK, les
priorités extensibles, le server push, les écrivains de réponses en flux
continu et WebTransport au-dessus de [`core.net.quic`](/fr/docs/stdlib/net/quic/).

## Choisir une couche HTTP/3 {#choosing-an-http3-layer}

| Besoin | Espace de noms | Types et points d’entrée principaux |
| --- | --- | --- |
| Client ou serveur HTTP/3 en direct sur sockets QUIC/UDP | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Machine à états RFC 9114 sans E/S, transports personnalisés ou tests déterministes | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Compression d’en-têtes QPACK sans état ou dynamique (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Priorités HTTP extensibles (RFC 9218) et ordonnancement Weft | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Server push, corps en flux continu à contre-pression ou WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Démarrage rapide {#quick-start}

Construisez une `H3Response` avec des en-têtes répétés, des en-têtes finaux et une limite explicite de section de champs `H3Settings` sans ouvrir de socket UDP :

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Alignement sur les spécifications {#specification-alignment}

| Spécification | Titre | Portée |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Codec de trames, `SETTINGS`, flux unidirectionnels de contrôle/push, requêtes, réponses, server push |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Table statique à 99 entrées, table dynamique, entiers préfixés, flux d’encodeur/décodeur, sections de champs |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | En-tête `priority`, trames `PRIORITY_UPDATE`, ordonnancement `H3Priority` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Table de Huffman | Codec canonique de Huffman partagé entre HPACK et QPACK |

## `core.net.h3` vs `core.net.http3` {#core-net-h3-vs-core-net-http3}

La pile HTTP/3 est scindée en deux espaces de noms coopérants partageant une source de vérité unique pour les constantes filaires et les codes d’erreur :

- **`core.net.h3`** est le **moteur de protocole sans E/S** : trames filaires
  RFC 9114 (`H3Frame`), `H3Settings`, machine à états `H3Connection`,
  `H3Request`/`H3Response`, codecs QPACK complets (`static_table`,
  `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`,
  `session`), priorités RFC 9218 (`H3Priority`), server push (`PushEmitter`),
  flux continu à contre-pression (`H3DataSink`/`H3StreamingResponse`),
  primitives de session WebTransport (`WtSession`) et façades protocolaires
  typées (`H3Client`/`H3Server`).
- **`core.net.http3`** est la **couche d’exécution QUIC en direct** construite
  directement au-dessus de `core.net.h3` et
  `core.net.quic.{QuicConnection, QuicListener, QuicStream}` : son module chapeau
  réexporte `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`,
  `Http3ErrorCode`, `H3FrameType`, `Http3Frame` et les adaptateurs
  `QpackEncoder`/`QpackDecoder` acceptant des valeurs `HeaderField` HTTP/2
  (tandis que `Http3Response` réside dans `core.net.http3.client` et que
  `Http3Request`/`Http3RequestHandle` résident dans `core.net.http3.server`).
  Son type de code d’erreur est directement unifié via
  `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, et
  `core.net.http3.frame` puise ses constantes RFC 9114 de type de trame
  (`FT_*`) et `SETTINGS` (`SETTING_*`) directement depuis `core.net.h3.frame`.

Utilisez `core.net.http3.{Http3Client, Http3Server}` lors de l’ouverture de
véritables connexions réseau QUIC. Utilisez `core.net.h3.*` directement pour
piloter un transport personnalisé, effectuer des tests déterministes ou embarquer
les codecs HTTP/3 et QPACK dans des mandataires et frameworks tels que
`core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`, `WeftH3RequestHandler<H>`)
et `core.net.weft.http3` (`WeftQuicConfig`, `Http3WeftServer<H>`).

## Carte des modules {#module-map}

| Préoccupation | Module | Types et fonctions clés |
| --- | --- | --- |
| Codec de trames | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Réglages | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| Requêtes / réponses | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Machine à états de connexion | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Priorité (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Server push (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Corps en flux continu | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| Encodeur / décodeur QPACK | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| Session QPACK | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| Tables QPACK | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| Primitives filaires QPACK | `core.net.h3.qpack.{instructions, integer, huffman}` | Instructions des flux encodeur/décodeur, entiers préfixés RFC 9204 §4.1.1, Huffman RFC 7541 §B |
| Façades de protocole | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Erreurs | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, codes QPACK `0x0200`–`0x0202`) |
| Client d’exécution QUIC en direct | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Serveur d’exécution QUIC en direct | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Adaptateurs d’exécution | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (puisés dans `core.net.h3.frame`), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (réexportation de `core.net.h3.error.H3ErrorCode`) |

## Données de requête et de réponse {#request-and-response-data}

`H3Request.get(authority, path)` et `H3Request.post(authority, path, body)`
construisent des requêtes, et `.with_header(name, value)` ajoute des champs
dans l’ordre d’insertion. Chaque `QpackHeaderField` expose les champs publics
`name` et `value`. `H3Request.body_bytes()` emprunte la charge utile, et
`into_parts()` consomme la requête en
`(method, scheme, authority, target, headers, body)`.

`H3Connection.send_response(stream_id, &response)` met en file une trame
`HEADERS` commençant par `:status`, une trame `DATA` pour les charges utiles
non vides et une trame `HEADERS` de queue pour les en-têtes finaux non vides
avec `FIN` activé. Appelez `drain_outbound()` et `StreamWrite.into_parts()`
pour extraire `(stream_id, bytes, fin)`. Les pairs peuvent livrer les octets de
manière incrémentale ; `take_request()` et `take_response(stream_id)` retournent
les messages achevés une seule fois après `FIN`. Les réponses informatives `1xx`
laissent le flux ouvert pour la réponse finale, tandis qu’un `DATA` avant le
`HEADERS` initial ou un `FIN` au milieu d’une trame retourne des erreurs de
protocole.

Lors du pontage vers Weft (`core.net.weft.h3_conversion`), les cibles sont
scindées au premier `?` (distinguant l’absence de requête `/cogs` d’une requête
vide `/cogs?`), l’autorité est projetée vers `host`, les en-têtes répétés
conservent leur ordre, `TRACE` correspond à `Method.Trace` et les méthodes non
reconnues retournent `WeftError.MethodNotAllowed`.

:::note{title="Note sur le compilateur natif macOS"}
La conversion de réponse HTTP/3 et les chemins de décodage Huffman QPACK
s’exécutent dans l’interpréteur ; la compilation AOT native macOS rejette
actuellement le tableau de travail à taille fixe du décodeur Huffman et les
lectures de tableaux compactés à travers les flots de contrôle dans la
conversion Weft.
:::

## Codes d’erreur et constantes filaires unifiés {#unified-error-codes-and-wire-constants}

`core.net.http3` réutilise directement les définitions protocolaires de
`core.net.h3` plutôt que de dupliquer les tables filaires :

- **`core.net.http3.error`** : unifie les codes d’erreur via `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;`, de sorte que `Http3ErrorCode` et `H3ErrorCode` forment un type identique portant toutes les constantes RFC 9114 §8.1 (`0x0100`–`0x0110`) et RFC 9204 §6 (`0x0200`–`0x0202`) ainsi que `Display`, `Debug`, `PartialEq` et `Eq`.
- **`core.net.http3.frame`** : monte les constantes de type de trame RFC 9114 (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) depuis `core.net.h3.frame` pour `H3FrameType.to_u64` et associe directement par alias `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` et `H3_SETTINGS_QPACK_BLOCKED_STREAMS` à `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`.

## Réglages de connexion et façades de transport {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` omet `MAX_FIELD_SECTION_SIZE` (`0x06`) ; appelez
  `with_field_section_limit(max)` pour annoncer une limite explicite (y compris
  `0`). Passez les réglages à `ClientOptions.with_settings` ou
  `ServerOptions.with_settings`.
- Dans `core.net.h3`, `H3Server.bind` ouvre un véritable point de terminaison
  UDP (le port `0` attribue un port éphémère, inspecté via `local_addr()`,
  libéré via `close().await`), en répartissant chaque requête achevée vers une
  fermeture (`run`) ou `H3Handler.serve` (`run_with`). Pour les applications
  Weft, `core.net.weft.h3` enveloppe `H3Server` avec `WeftH3Config` (`server`,
  `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`),
  `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) et
  `WeftH3RequestHandler<H>` (implémentant `H3Handler`). À l’inverse,
  `core.net.h3.client.H3Client` câble actuellement une paire de lecture/écriture
  de transport simulée — utilisez **`core.net.http3.Http3Client`** pour les
  E/S client QUIC en direct sur UDP.
- `H3Client.connect` et `H3Client.connect_resumed` (`core.net.h3.client`) valident
  les URL HTTPS dotées d’un hôte (port `443` par défaut, gestion des littéraux
  IPv6 entre crochets, suppression des informations utilisateur et du chemin
  dans `:authority`), et `connect_resumed` rejette les données anticipées
  reprises dépassant l’allocation du ticket de session avant même la résolution
  du pair. `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` se
  connecte directement à une `SocketAddr` résolue.

## QPACK (`core.net.h3.qpack` & `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/fr/docs/stdlib/net/http3/qpack) compresse les en-têtes à l’aide d’une
table statique à 99 entrées, de chaînes littérales/Huffman et d’une table
dynamique optionnelle synchronisée sur des flux unidirectionnels dédiés
d’encodeur et de décodeur.

- Pour un encadrement sans état uniquement statique, utilisez
  `encode_field_section` / `decode_field_section` (ou `QpackSession.new(0, 0)`).
- Pour la compression par table dynamique, construisez
  `QpackSession.new(encoder_cap, decoder_cap)` (ou
  `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) et échangez les mises à
  jour d’encodeur et les acquittements de décodeur dans l’ordre. Lorsque le
  décodage retourne `QpackProgress.Blocked`, conservez le bloc d’en-têtes et
  réessayez après avoir appliqué des octets supplémentaires du flux encodeur.

## Priorités (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority` modélise l’urgence RFC 9218 (`0..=7`, `0` la plus élevée, `3` par
défaut) et la livraison incrémentale (`Bool`, `false` par défaut). Ses champs
sont privés ; lisez-les via `urgency(&self) -> UInt8`,
`is_incremental(&self) -> Bool` et comparez l’ordre de priorité avec
`beats(&self, other: &H3Priority) -> Bool` :

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` est consultatif ; les ordonnanceurs et
`core.net.weft.h3_priority.PrioritySlot` de Weft le consomment explicitement.

## Invariants de protocole {#protocol-invariants}

| Invariant | Module |
| --- | --- |
| L’occupation en octets de la table dynamique ne dépasse jamais la capacité négociée ; les entrées référencées ne sont pas évincées | `core.net.h3.qpack.dynamic_table` |
| Le décodeur canonique de Huffman RFC 7541 Annexe B rejette les symboles EOS et le bourrage invalide | `core.net.h3.qpack.huffman` |
| Les types de flux unidirectionnels contrôle, push et QPACK sont validés avant la répartition des trames | `core.net.h3.{frame, connection}` |

## Pages d’approfondissement {#deep-dive-pages}

- [Trames (RFC 9114 §7)](/fr/docs/stdlib/net/http3/frames) — toutes les variantes de trames, préfixes de types de flux, règles de légalité, identifiants `SETTINGS`, `GOAWAY`.
- [QPACK (RFC 9204)](/fr/docs/stdlib/net/http3/qpack) — entiers préfixés, tables statique/dynamique, instructions des flux encodeur/décodeur, codec Huffman, API de session.
- [Priorité (RFC 9218)](/fr/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, analyse Structured-Header et `PrioritySlot` de Weft.
- [Server push (RFC 9114 §4.6)](/fr/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` et `CANCEL_PUSH`.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.net.h3` (parapluie) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (parapluie) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` & `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — transport QUIC v1 acheminant les flux HTTP/3.
- [`core.net.tls13`](/fr/docs/stdlib/net/tls/) — poignée de main TLS 1.3 négociant l’ALPN `"h3"`.
- [`core.net.http2`](/fr/docs/stdlib/http2) — HTTP/2 + HPACK partageant le livre de codes Huffman.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — framework serveur HTTP intégrant les gestionnaires et priorités HTTP/3.

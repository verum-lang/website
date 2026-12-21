---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "Implémentation purement Verum de HTTP/3 (RFC 9114), QPACK (RFC 9204) et des priorités extensibles (RFC 9218) — façades client et serveur au-dessus du transport core.net.quic."
locale: "fr"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/fr/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

Une implémentation purement Verum de HTTP/3, de la compression d’en-têtes
QPACK et du schéma de priorités extensibles :

| Spéc. | Titre | Portée |
|-------|-------|--------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Couche trames, SETTINGS, flux, requêtes, réponses |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | Tables statique + dynamique, état d’encodeur et de décodeur |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | En-tête `priority` / trame `PRIORITY_UPDATE` |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | Table de Huffman | Réutilisée par l’encodage de chaînes QPACK |

`core.net.h3` fournit le codec de trames RFC 9114, le codec QPACK RFC 9204,
les priorités RFC 9218 et la machine à états du protocole au-dessus de
[`core.net.quic`](/fr/docs/stdlib/net/quic/). À ses côtés, `core.net.http3`
exporte l’environnement d’exécution en Verum pur `Http3Client` et
`Http3Server` directement sur `core.net.quic.{QuicConnection, QuicListener,
QuicStream}`, en réutilisant `core.net.h3.qpack` pour la compression
d’en-têtes. La couche QUIC fournit les flux ; les trames HTTP/3 circulent à
l’intérieur, et QPACK utilise une paire de flux unidirectionnels réservés par
direction conformément à la RFC.

## Carte des modules {#module-map}

| Domaine | Module | Types clés |
|---------|--------|------------|
| Couche trames (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Paramètres | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| Requêtes / réponses | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| Façade client | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Façade serveur | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Pilote de connexion | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Priorité (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| Encodeur QPACK | `core.net.h3.qpack.encoder` | `encode_field_section` |
| Décodeur QPACK | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| Table statique QPACK (99 entrées) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| Table dynamique QPACK | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, capacité + éviction |
| Huffman (RFC 7541 App B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, table canonique |
| Erreurs | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Client d’exécution QUIC | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Serveur d’exécution QUIC | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Trames HTTP/3 et QPACK d’exécution | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## Données de requête et de réponse {#request-and-response-data}

`H3Request.get(authority, path)` et `H3Request.post(authority, path, body)`
construisent des requêtes. Appelez `with_header(name, value)` pour ajouter un
champ. Une `H3Response` renvoyée expose son statut, ses en-têtes ordonnés,
les octets de son corps et ses en-têtes de fin (trailers). Chaque
`QpackHeaderField` possède des champs publics `name` et `value`. Les noms
répétés conservent leur ordre d’insertion.

`H3Request.body_bytes()` emprunte la charge utile. Consommer une requête avec
`into_parts()` fournit sa méthode, son schéma, son autorité, sa cible de
requête, ses champs ordinaires et son corps, dans cet ordre. Weft découpe la
cible au premier `?`. Les cibles `/cogs` et `/cogs?` produisent respectivement
une requête absente et une requête vide. L’autorité HTTP/3 fournit la valeur
`host`. Les autres champs d’en-tête répétés conservent leur ordre. La méthode
d’extension `TRACE` correspond à `Method.Trace`, et une méthode non prise en
charge renvoie `WeftError.MethodNotAllowed`.

Pour fournir des champs répétés dans une réponse, ajoutez chaque valeur à un
`Headers` et passez-le à `Response.with_headers(headers)`. La conversion Weft
préserve le statut, les champs ordonnés et le corps. Sous macOS, le compilateur
natif refuse une conversion qui lit un tableau compacté à travers le flot de
contrôle ; l’interpréteur exécute la même conversion.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` met en file une trame
HEADERS avec `:status` en premier, une trame DATA pour un corps non vide et
une seconde trame HEADERS pour des en-têtes de fin non vides. L’écriture mise
en file porte FIN. Pour récupérer les octets de flux encodés, appelez
`drain_outbound()`.

Appelez `into_parts()` sur chaque `StreamWrite` sortant pour obtenir son
identifiant de flux, ses octets et son drapeau FIN. Un pair peut recevoir la
trame octet par octet. `take_request()` et `take_response(stream_id)` livrent
les messages terminés une seule fois, après FIN. Les réponses d’information
laissent le flux ouvert pour la réponse finale. Les champs de fin d’une
réponse restent séparés de ses en-têtes initiaux. DATA avant les en-têtes
initiaux et FIN au sein d’une trame partielle sont des erreurs. Ces chemins
d’envoi et de réception s’exécutent dans l’interpréteur ; sous macOS, la
compilation native s’arrête sur le tableau de travail de taille fixe du
décodeur Huffman.

## Paramètres de connexion et transport {#connection-settings-and-transport}

`H3Settings.defaults()` laisse la limite de taille de section de champs non
spécifiée. Utilisez `with_field_section_limit(maximum)` pour annoncer une
limite finie, y compris zéro. Passez les paramètres résultants à
`ClientOptions.with_settings` ou `ServerOptions.with_settings`. La connexion
les écrit dans sa première trame sur le flux de contrôle. Voir
[Trames HTTP/3](/fr/docs/stdlib/net/http3/frames).

Le pilote de connexion HTTP/3 accepte des octets de flux QUIC et met en file
les écritures sortantes. Le client de haut niveau résout un pair et construit
l’état HTTP/3. Sa lecture de transport renvoie un lot vide et son écriture
écarte le lot, de sorte qu’une requête via cette façade ne reçoit pas de
réponse réseau. `H3Server.bind` ouvre un point de terminaison UDP
et renvoie une erreur de liaison pour une adresse invalide ou un port occupé.
Passez le port zéro pour demander un port disponible, lisez l’adresse liée
avec `local_addr()`, et libérez-la avec `close().await`. Chaque requête
achevée donne lieu à un appel du gestionnaire. Le serveur lit le corps depuis
le flux QUIC authentifié et envoie les en-têtes et le corps de la réponse sur
ce même flux. L’écouteur libère son socket lorsque sa tâche propriétaire est
annulée.

Les deux constructeurs clients exigent une URL HTTPS avec un hôte. Ils
utilisent le port 443 lorsque l’autorité omet un port et préservent les ports
explicites dans l’autorité HTTP. Un littéral IPv6 entre crochets est analysé
localement. Les informations d’utilisateur et le chemin de requête sont exclus
de l’autorité. Le constructeur repris rejette les données anticipées
supérieures à l’allocation du ticket avant de résoudre le pair.

Le client de haut niveau expose `get(path)`, `post(path, content_type, body)`
et `send(&request)`. Le serveur accepte une fermeture avec `run(handler)` ou
une implémentation de `H3Handler.serve(&self, req)` avec `run_with(handler)`.

## QPACK {#qpack}

[QPACK](./qpack.md) encode les champs d’en-tête HTTP à l’aide d’une table
statique de 99 entrées, de chaînes littérales et d’une table dynamique
optionnelle. L’encodeur envoie les modifications de table sur un flux séparé.
Une section de champs peut arriver avant une entrée dont elle a besoin.

### Une session, deux directions {#one-session-both-directions}

Utilisez `core.net.h3.qpack.QpackSession` lorsque vous gérez les deux flux de
contrôle. Le premier argument de `new` limite la table de l’encodeur et le
second limite la table du décodeur. Avec les deux capacités fixées à zéro,
`encode_field_section` et `decode_field_section` fonctionnent sans aucun
trafic sur les flux de contrôle.

Pour les références dynamiques, définissez la capacité de l’encodeur et
appelez `encode_stream` et `decode_stream` avec l’identifiant de flux et la
limite de flux bloqués. Échangez les mises à jour d’encodeur et les retours de
décodeur dans l’ordre. Lorsque le décodage renvoie `QpackProgress.Blocked`,
conservez le bloc original et réessayez après avoir traité les mises à jour
de l’encodeur. L’appelant planifie les réessais et l’annulation.

### Couverture des tests à réponse connue {#known-answer-test-coverage}

| Test | Fichier |
|------|---------|
| Table statique — 99 entrées + rejet hors plage | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Aller-retour Huffman (RFC 7541 §C.4 + test de charge de 256 octets) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Aller-retour encodeur/décodeur (4 variantes de représentation) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Priorités {#priorities}

`core.net.h3.priority` analyse l’en-tête `priority` (RFC 9218 §4) et la trame
`PRIORITY_UPDATE` (§6). Les priorités portent deux paramètres :

- `u` — **urgence**, entier 0–7 (0 est la plus élevée), par défaut 3.
- `i` — **incrémental**, booléen, par défaut `false`. Lorsqu’il vaut `true`,
  le serveur peut entrelacer des morceaux DATA provenant de plusieurs requêtes
  concurrentes de même urgence.

```verum
// Le type est `H3Priority`, et `urgency` / `incremental` sont des CHAMPS,
// pas des méthodes d’accès. Il n’y a pas de type `Urgency` — l’urgence est
// un `UInt8` dans 0..7 (0 = la plus élevée, défaut 3) selon la RFC 9218 §4.1.
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` est une fonction LIBRE et prend la VALEUR brute d’en-tête
// sous forme d’octets, pas un Text — il n’y a pas de `H3Priority.parse`.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Les priorités sont des indications — l’ordonnanceur côté serveur les utilise
pour ordonner les trames DATA sortantes mais n’est pas tenu d’y obéir (selon
§5).

## Contrats de raffinement {#refinement-contracts}

Invariants H3 (l’essentiel de H3 consiste en de la manipulation au niveau
octet, mais la table dynamique QPACK en porte un) :

| Invariant | Module |
|-----------|--------|
| Taille de la table dynamique ≤ capacité négociée | `qpack.dynamic_table` |
| Arbre de Huffman des trames HEADERS bien formé (RFC 7541 Annexe B) | `qpack.huffman` |
| Identifiant du flux de contrôle < 4 (réservé) | `connection` |

## Pages détaillées {#deep-dive-pages}

- [Trames (RFC 9114 §7)](/fr/docs/stdlib/net/http3/frames) — les 7 types de trames exacts au niveau octet,
  légalité contrôle vs requête, identifiants SETTINGS.
- [QPACK (RFC 9204)](/fr/docs/stdlib/net/http3/qpack) — tables statique + dynamique, codec
  d’entier préfixé, Huffman, instructions de flux encodeur / décodeur, sections de champs.
- [Priorité (RFC 9218)](/fr/docs/stdlib/net/http3/priority) — H3Priority, trames PRIORITY_UPDATE,
  analyse d’en-têtes structurés.
- [Poussée serveur (§4.6 + §7.2.5)](/fr/docs/stdlib/net/http3/server-push) — PushEmitter,
  cycle de vie de `push_id`, MAX_PUSH_ID / CANCEL_PUSH.

## Statut {#status}

`core.net.h3` et `core.net.http3` fournissent le codec de trames HTTP/3 en
Verum pur, les primitives QPACK à table statique et dynamique, l’analyse
des priorités RFC 9218, l’émetteur de poussée serveur et les façades
client/serveur. La couverture de conformité sur `net/h3` et `net/http3` est
partielle, avec une couverture interpréteur pour les suites de trames,
QPACK, priorités et poussée serveur aux côtés de vérifications AOT natives
ciblées (types de trames, varints, DATA, GOAWAY, SETTINGS et préfixes de
flux de contrôle). Les sessions QPACK à table dynamique nécessitent une
planification explicite par l’appelant pour les flux bloqués, et la
compilation native sous macOS se heurte aux limitations d’abaissement des
tableaux compactés et du tableau de travail Huffman mentionnées ci-dessus.
Consultez `core-tests/INVENTORY.md` pour les lignes de conformité par
sous-module.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — le transport sur lequel repose HTTP/3.
- [`core.net.tls13`](/fr/docs/stdlib/net/tls/) — négociation TLS 1.3 consommée par QUIC.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — les intergiciels (disjoncteurs,
  réessais, limiteurs de débit) se placent au-dessus de H3 côté serveur.

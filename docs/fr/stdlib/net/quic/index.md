---
sidebar_position: 1
title: core.net.quic — Transport QUIC v1
description: "Implémentation purement Verum des RFC 9000, RFC 9001 et RFC 9002 avec phases de connexion typées, pompes UDP sensibles à l'annulation et contrôle de congestion enfichable."
status: partial
status_detail: "Les modules de version, d'identifiant de connexion et d'erreur sont stables sous l'interpréteur ; la suite parapluie QUIC ainsi que ack_ranges, connection, frame, packet, stream, transport_params, recovery, recovery.{rtt, cc.{new_reno, cubic, bbr}}, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream} et connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx} disposent d'une couverture partielle, tandis que connection_sm.aead reste non vérifié."
locale: "fr"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "bb1af4708729d5b1"
slug: "/fr/docs/stdlib/net/quic"
---

# `core.net.quic` — Transport QUIC v1 {#core-net-quic-quic-v1-transport}

`core.net.quic` est la pile de transport QUIC version 1 en pur Verum
(**Anneau 5 — domaine** dans `core/rings.toml`), construite sans aucune
dépendance envers une bibliothèque C QUIC externe. Elle associe une façade
d’exécution asynchrone de haut niveau (`QuicConnection`, `QuicListener`,
`QuicStream`, `QuicConfig`) à un moteur de protocole modulaire sans E/S
(`packet`, `frame`, `crypto`, `recovery`, `stream_sm`, `connection_sm`,
`transport`).

## Choisir une couche QUIC {#choosing-a-quic-layer}

| Besoin | Module(s) | Types principaux et points d’entrée |
| --- | --- | --- |
| Connexions et flux QUIC client/serveur asynchrones de haut niveau | `core.net.quic`, `core.net.quic.api` | `QuicConfig`, `QuicConnection`, `QuicListener`, `QuicStream`, `QuicClient`, `QuicServer` |
| Analyse de paquets sans E/S, codec de trames à 24 variantes et paramètres de transport | `core.net.quic.{packet, frame, transport_params, version, connection_id}` | `Packet`, `QuicFrame`, `TransportParams`, `VERSION_1`, `ConnectionId` |
| Machine à états de connexion typée, assemblage de flux et pompe UDP | `core.net.quic.{connection_sm, stream_sm, transport}` | `HandshakeDriver`, `SendStream`, `RecvStream`, `ConnectionPump`, `SimNetwork` |
| Détection de pertes, estimation RTT, lissage et contrôle de congestion | `core.net.quic.{recovery, recovery.cc, pacer}` | `LossDetection`, `RttEstimator`, `NewReno`, `Cubic`, `Bbr`, `Pacer` |
| Protection de paquets, protection d’en-tête, mises à jour de clé et jetons Retry/d’adresse | `core.net.quic.{crypto, key_update, address_token, stateless_reset}` | `KeyUpdateSm`, `AddressTokenKey`, `StatelessResetKey` |
| Validation de chemin, DPLPMTUD, CID QUIC-LB et ordonnancement multi-chemins | `core.net.quic.{path, path_mtu, lb_cid, multipath}` | `PathManager`, `PmtuTracker`, `CidGenerator`, `WeightedScheduler` |

## Démarrage rapide {#quick-start}

Validez les constantes de négociation de version QUIC et construisez un `ConnectionId` sûr pour le fil sans ouvrir de socket UDP :

```verum
mount core.net.quic.version.{VERSION_1, is_supported, is_greased};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    assert(is_supported(VERSION_1));
    assert(!is_greased(VERSION_1));
    let cid = ConnectionId.from_bytes(b"verum-cid").unwrap();
    assert_eq(cid.len(), 9);
    print(f"quic ok: v1={VERSION_1}, cid_len={cid.len()}\n");
}
```

## Alignement sur les spécifications {#specification-alignment}

| Spécification | Titre | Portée |
| --- | --- | --- |
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Encadrement des paquets, flux, contrôle de flux, validation de chemin, rotation de CID, délai d’inactivité |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Protection des paquets Initial / Handshake / 1-RTT, protection d’en-tête, mise à jour de clé |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Comptabilisation des paquets sollicitant un ACK, estimateur RTT, PTO, NewReno, lisseur |
| [RFC 9221](https://datatracker.ietf.org/doc/html/rfc9221) | Unreliable Datagram Extension to QUIC | Trames `DATAGRAM` (`0x30`/`0x31`) et `max_datagram_frame_size` |
| [RFC 9438](https://datatracker.ietf.org/doc/html/rfc9438) | CUBIC for Fast Long-Distance Networks | Contrôleur de congestion `Cubic` |
| [RFC 8899](https://datatracker.ietf.org/doc/html/rfc8899) | Packetization Layer Path MTU Discovery | Machine à états DPLPMTUD `PmtuTracker` |
| [RFC 9000 §15](https://datatracker.ietf.org/doc/html/rfc9000#section-15) | Constantes de version et GREASE (plus RFC 9369 `VERSION_2`, RFC 8701) | Constantes de `version` et gestion GREASE |

## Carte des modules {#module-map}

| Préoccupation | Module | Types et fonctions clés |
| --- | --- | --- |
| Poignées d’exécution | `core.net.quic` et `core.net.quic.{connection, stream}` | `QuicConfig` (racine), `QuicConnection`, `QuicListener`, `QuicStream`, `ConnectionEvent`, `StreamDirection` |
| Erreurs | `core.net.quic.error` | `QuicError`, `TransportErrorCode`, `ApplicationErrorCode` |
| Gestion des versions | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `VERSION_NEGOTIATION`, `is_supported`, `is_greased` |
| Identifiants de connexion | `core.net.quic.connection_id` | `ConnectionId`, `MAX_CID_LEN`, `CidError` |
| Pool de CID | `core.net.quic.cid_pool` | `CidPool`, `CidEntry`, `CidIssuer`, `CidPoolError` |
| CID répartiteur de charge | `core.net.quic.lb_cid` | `LbCidProfile`, `LbConfig`, `CidGenerator`, `CidDecoder`, `LbCidError` (routage QUIC-LB) |
| Couche paquets | `core.net.quic.packet` | `Packet`, `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Codec de trames | `core.net.quic.frame` | `QuicFrame` (24 variantes), `decode_frame`, `encode_frame`, `decode_all_frames` |
| Plages ACK | `core.net.quic.ack_ranges` | `AckRanges` (disjointes, strictement décroissantes, écart ≥ 2) |
| Paramètres de transport | `core.net.quic.transport_params` | `TransportParams`, `PreferredAddress`, `encode`, `decode`, `bounds_ok` |
| Cryptographie | `core.net.quic.crypto` et `core.net.quic.connection_sm.{keys, aead}` | Secrets/clés Initial, protection d’en-tête, étiquette Retry (`crypto`) ; dérivation de clés Handshake/1-RTT et AEAD `QuicSpaceKeys` (`connection_sm.{keys, aead}`) |
| Validation de chemin | `core.net.quic.path` | `PathManager`, `PATH_CHALLENGE`/`PATH_RESPONSE`, anti-amplification |
| Découverte du MTU de chemin | `core.net.quic.path_mtu` | `PmtuTracker`, `PmtuState`, `BASE_PLPMTU`, `ETHERNET_PLPMTU`, `MAX_PLPMTU` |
| Ordonnancement multi-chemins | `core.net.quic.multipath` | `PathSet`, `PathId`, `PerPathState`, `MultipathScheduler`, `WeightedScheduler`, `LowestRttScheduler` |
| Machine à états de flux | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Machine à états de connexion | `core.net.quic.connection_sm` | Phases typées (`Initial` → `Handshake` → `OneRtt` → `Closing` / `Draining`), `handshake_driver.HandshakeDriver`, `dispatch.CryptoChunk`, `tx`, `rx`, `coalesce`, `retry` |
| Réinitialisation sans état | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet`, `build_stateless_reset`, `try_match_stateless_reset` |
| Pertes et récupération | `core.net.quic.recovery` | `LossDetection`, `RttEstimator`, `PnSpace`, `PnSpaceKind` |
| Contrôle de congestion | `core.net.quic.recovery.cc` | Protocole `CongestionCtrl` + `NewReno`, `Cubic`, `Bbr` réexportés (`cc.{new_reno, cubic, bbr}`) |
| Mise à jour de clé (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, `KeyUpdateError`, `confidentiality_limit`, `integrity_limit` |
| Lisseur (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` à seau de jetons, `PacerDecision` |
| Temporisateur d’inactivité (RFC 9000 §10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker`, `TickResult`, `IdleTimeoutError` |
| Jetons d’adresse (RFC 9000 §8.1.3) | `core.net.quic.address_token` | `AddressTokenKey`, `QuicTokenKind`, `TokenPlaintext`, `issue`, `verify` |
| Transport / pompe UDP | `core.net.quic.transport` | `UdpTransport`, `RealUdpTransport`, `SimNetwork`, `ConnectionPump`, `ServerListener`, `batch_io` |
| Façade haut niveau | `core.net.quic.api` | `QuicClient`, `QuicServer`, `QuicClientOptions`, `QuicApiStream`, `QuicSendStream`, `QuicRecvStream` |
| Observabilité | `core.net.quic.{stats, stats_prometheus}` | `QuicStats`, `EndpointStats`, `render_connection`, `render_endpoint` |

`WeightedScheduler.next_path(&paths)` retourne `Maybe<PathId>`, en
sélectionnant le chemin éligible ayant le plus faible ratio de sélections
antérieures sur poids (les égalités suivent l’ordre des chemins). Les chemins
retirés et ceux de poids nul sont ignorés ; un ensemble éligible vide retourne
`Maybe.None`.

## Architecture {#architecture}

Chaque connexion pilote l’assemblage et le lissage des paquets TX, le
déchiffrement des paquets RX et la répartition des trames, ainsi que les
temporisateurs de détection de pertes / PTO au sein d’un unique `loop` +
`select` de `ConnectionPump.run` sensible à l’annulation (multiplexant
l’annulation, `sleep_until` et `UdpRecvFuture`) plutôt que par des tâches
détachées :

```text
┌─────────────────────── QuicConnectionSm<OneRtt> ───────────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │  temporisateur PTO  │<─── rappels PTO / OnAck          │
│                    └──────────┬──────────┘                                  │
│                               v                                             │
│   écritures app ->┌─────────────────┐   lissage  ┌───────────────┐          │
│                   │  TX : pompe     │──────────> │ UdpTransport  │          │
│                   │  - coalesce     │            │ .send(dgram)  │          │
│                   │  - prot. en-tête│            └───────────────┘          │
│                   │  - scell. AEAD  │                                       │
│                   │  - build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport  │          │
│                                                  │ .recv()       │          │
│                    ┌─────────────────┐           └───────┬───────┘          │
│    lectures app <- │  RX : pompe     │<─── datagramme ───┘                  │
│                    │  - ouv. en-tête │                                      │
│                    │  - ouv. AEAD    │                                      │
│                    │  - décod. trames│                                      │
│                    │  - répart. SM   │                                      │
│                    └────────┬────────┘                                      │
│                             v                                               │
│         SM connexion (typée) ──> FC flux ──> {MAX_DATA, MAX_STREAM_DATA}    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

Trois engagements de conception structurent chaque couche :

1. **Invariants de protocole vérifiés** — les constructeurs et transitions
   d’états appliquent la disjonction des plages ACK (`AckRanges`), les limites
   d’anti-amplification (`sent <= 3 * received` avant validation du chemin), les
   plafonds de CID actifs (`CidPool`), la fenêtre de congestion minimale NewReno
   (`2 * MAX_DATAGRAM_SIZE`) et les bornes des paramètres de transport RFC 9000
   §18.2.
2. **Transitions de phases typées** — `QuicConnectionSm<S>` progresse à travers
   `Initial`, `Handshake`, `OneRtt`, `Closing` et `Draining` en consommant
   l’état précédent afin qu’aucune trame 1-RTT ne puisse être émise avant
   l’achèvement de la poignée de main.
3. **Annulation en boucle unique** — `ConnectionPump.run` pilote TX, RX et
   les temporisateurs de récupération de manière coopérative dans une unique
   boucle `select` gardée par un `CancellationToken` afin que l’arrêt les
   interrompe tous les trois proprement ensemble.

### Réassemblage de flux et rotation de CID {#stream-reassembly-and-cid-rotation}

- `RecvStream.read()` retourne le préfixe contigu à partir du prochain octet non
  lu ainsi qu’un drapeau indiquant si le flux a atteint sa taille finale. Les
  trous laissent les fragments ultérieurs en tampon, et les fragments qui se
  chevauchent ou se répètent livrent chaque octet une seule fois.
- `CidPool.on_new_connection_id(...)` valide la limite de CID actifs après
  prise en compte des retraits proposés, retournant les séquences à retirer en
  cas d’admission et laissant inchangés les identifiants actifs ainsi que les
  seuils de retrait en cas de rejet.

## Invariants de protocole {#protocol-invariants}

Principaux invariants RFC 9000 / 9001 / 9002 appliqués à travers l’arborescence
du module :

| Invariant | Appliqué dans |
| --- | --- |
| `VERSION_1`, `VERSION_2` et `VERSION_NEGOTIATION` sont mutuellement distinctes ; les versions GREASE suivent `0x?A?A?A?A` | `core.net.quic.version` |
| La longueur de `ConnectionId` est strictement comprise dans `0..=20` octets | `core.net.quic.connection_id` |
| `AckRanges` reste disjoint, strictement décroissant, avec un écart ≥ 2 | `core.net.quic.ack_ranges` |
| L’allocation de numéros de paquets par espace est strictement monotone (`next_pn > largest_acked_sent`) | `core.net.quic.recovery.pn_space` |
| La fenêtre de congestion NewReno reste supérieure ou égale à `2 * MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `core.net.quic.recovery.cc.new_reno` |
| Le nombre de CID actifs du pair ne dépasse jamais `active_connection_id_limit` | `core.net.quic.cid_pool` |
| La sortie serveur avant validation respecte l’anti-amplification (`sent <= 3 * received`) | `core.net.quic.path` |
| Les paramètres de transport satisfont toutes les bornes RFC 9000 §18.2 (`TransportParams.bounds_ok()`) | `core.net.quic.transport_params` |
| L’échéance d’inactivité avance de façon monotone selon RFC 9000 §10.1 | `core.net.quic.idle_timeout` |

## API client/serveur de haut niveau et transport UDP {#high-level-client-server-api-and-udp-transport}

Pour le code applicatif, `core.net.quic` exporte `QuicConfig`,
`QuicConnection`, `QuicListener` et `QuicStream` :

```verum
mount core.net.addr.{SocketAddr};
mount core.net.quic.{QuicConfig, QuicConnection, QuicError, ApplicationErrorCode};

async fn quic_echo(peer: &SocketAddr) -> Result<List<Byte>, QuicError> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["echo"])
        .with_initial_max_data(1_048_576_u64);

    let conn = QuicConnection.connect(peer, config).await?;
    let stream = conn.open_bidi_stream().await?;
    stream.write_all(b"ping").await?;
    stream.finish().await?;

    let mut buf: [Byte; 64] = [0; 64];
    let n = stream.read(&mut buf[..]).await?;
    conn.close(ApplicationErrorCode.new(0_u64), &"done").await?;
    Result.Ok(List.from_slice(&buf[..n]))
}
```

`core.net.quic.api` fournit en outre des constructeurs d’options de point de
terminaison (`QuicClientOptions`, `QuicServerOptions`) et des moitiés de flux
scindées (`QuicApiStream.into_halves()` -> `(QuicSendStream, QuicRecvStream)`
préservant l’identifiant de flux). Les constructeurs d’options exposent
`transport_params()` (fenêtre de connexion client de 1 Mio, fenêtre de
connexion serveur de 10 Mio) ; notez que `QuicClient.connect` et
`QuicServer.bind` dans `core.net.quic.api` sont actuellement des stubs non
câblés renvoyant `Result.Err(...)` (utilisez
`core.net.quic.{QuicConnection, QuicListener}` ou `connection_sm` +
`RealUdpTransport` / `ServerListener`).

À la couche transport :

- `RealUdpTransport.bind` lie une adresse UDP (`local_addr()` retourne le port
  éphémère assigné lors d’une liaison au port `0`), fournit des datagrammes
  complets (`bytes()`, `peer_address()`, `ecn()`), rejette les datagrammes
  dépassant `max_datagram_size()` avec `TransportError.TooLarge`, et libère le
  port à `close()`. `core.net.quic.transport.batch_io` définit l’interface UDP
  par lots (`RealBatchUdp`, `BatchCapabilities`), bien que les points d’entrée
  noyau Linux `recvmmsg`/`sendmmsg` ne soient actuellement pas câblés et se
  rabattent sur des E/S à datagramme unique.
- `ServerListener.bind` multiplexe un unique socket UDP entre les connexions
  entrantes via `receive_one().await` et `accept().await`, en routant les
  paquets Initial client retransmis adressés soit au DCID d’origine, soit au SCID
  choisi par le serveur.
- `SimNetwork` fournit un réseau de datagrammes en mémoire déterministe avec
  perte de paquets configurable pour les tests de simulation
  (`with_reorder_rate_bp` est stocké sur `SimNetwork`, tandis que la
  simulation du réordonnancement et de la latence n’est pas encore appliquée
  dans `SimUdpTransport`).

:::note{title="Note sur l'interpréteur pour les justificatifs TLS dynamiques"}
La libération de la dernière session serveur sur `ServerListener` peut
actuellement signaler une erreur de destruction sur un justificatif TLS alloué
sur le tas après la libération du port UDP.
:::

## Descendre vers `connection_sm` {#dropping-down-to-connectionsm}

Utilisez `core.net.quic.connection_sm` lors de l’intégration de QUIC avec une
couche datagramme personnalisée ou `SimNetwork`. `QuicConnectionSm<S>` progresse
par transitions consommatrices (`promote_to_handshake`, `promote_to_app`, `close`,
`recv_peer_close`). `core.net.quic.connection_sm.handshake_driver.HandshakeDriver`
ingère des fragments TLS via
`receive_crypto_chunk(CryptoChunk.new(space, offset, bytes))` (`CryptoChunk`
réside dans `core.net.quic.connection_sm.dispatch`) et expose l’achèvement
vérifié via `completion()`.

| Étape de la boucle d’événements | Point d’entrée |
| --- | --- |
| Analyser un paquet entrant | `parse_long_packet` / `parse_short_packet` (`core.net.quic.connection_sm.rx`) |
| Drainer les trames sortantes | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| Vérifier l’achèvement de la poignée de main | `HandshakeDriver.handshake_complete() -> Bool`, puis `promote_to_app` |
| Faire avancer les temporisateurs de chemin | `path_control.on_timer(pm, now) -> TimerOutcome` |

## Contrôle de congestion {#congestion-control}

Les trois contrôleurs implémentent `core.net.quic.recovery.cc.CongestionCtrl` :

```verum
public type CongestionCtrl is protocol {
    fn on_packet_sent(&mut self, bytes: UInt32);
    fn on_ack_received(&mut self, acked_bytes: UInt32, rtt: Duration, now: Instant);
    fn on_packets_lost(&mut self, lost_bytes: UInt32, now: Instant);
    fn on_pto(&mut self, now: Instant);
    fn window(&self) -> UInt32;
    fn bytes_in_flight(&self) -> UInt32;
    fn should_pace(&self) -> Bool;
    fn pacing_rate(&self) -> UInt64;
};
```

- **`NewReno`** (`core.net.quic.recovery.cc.new_reno`) — algorithme de référence
  RFC 9002, par défaut dans `connection_sm`.
- **`Cubic`** (`core.net.quic.recovery.cc.cubic`) — contrôleur à croissance
  cubique RFC 9438.
- **`Bbr`** (`core.net.quic.recovery.cc.bbr`) — machine à états BBR (`Startup`,
  `Drain`, `ProbeBw`, `ProbeRtt`) avec filtres à fenêtre pour la bande passante
  et le RTT minimal.

## Observabilité {#observability}

Alimentez `QuicStats` via `set_counter` (totaux cumulatifs) et `set_gauge`
(mesures instantanées telles que le RTT lissé) à l’aide des noms de métriques
typés de `core.net.quic.stats`. `EndpointStats.merge_connection` additionne les
compteurs à travers les instantanés (évitez de fusionner deux fois le même
instantané cumulatif) et conserve la dernière valeur de jauge non nulle.

```verum
mount core.net.quic.stats.{EndpointStats};
mount core.net.quic.stats_prometheus.{render_endpoint};

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Les échantillons de point de terminaison ne portent aucune étiquette de
connexion ; les échantillons de connexion agrégés utilisent `conn="aggregate"`.

## Pages d’approfondissement {#deep-dive-pages}

- [Trames (RFC 9000 §19)](/fr/docs/stdlib/net/quic/frames) — les 24 variantes de `QuicFrame`, encodage varint, règles ack-eliciting et de sondage.
- [Paquets (RFC 9000 §17)](/fr/docs/stdlib/net/quic/packets) — en-têtes longs Initial / Handshake / 0-RTT / Retry, en-tête court 1-RTT, Version Negotiation, coalescence.
- [Cryptographie (RFC 9001)](/fr/docs/stdlib/net/quic/crypto) — secrets initiaux, scellement/ouverture AEAD, protection d’en-tête, étiquette d’intégrité Retry, mises à jour de clé.
- [Paramètres de transport (RFC 9000 §18)](/fr/docs/stdlib/net/quic/transport-params) — catalogue complet des paramètres, validation des bornes, agencement filaire.
- [Récupération (RFC 9002)](/fr/docs/stdlib/net/quic/recovery) — détection de pertes, estimateur RTT, recul PTO, NewReno / CUBIC / BBR, lissage, découverte PMTU.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.net.quic` (parapluie) | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.version` | **stable** | [core-tests/net/quic/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/version) |
| `core.net.quic.connection_id` | **stable** | [core-tests/net/quic/connection_id](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_id) |
| `core.net.quic.error` | **stable** | [core-tests/net/quic/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/error) |
| `core.net.quic.frame` | **partial** | [core-tests/net/quic/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/frame) |
| `core.net.quic.{ack_ranges, connection, packet, stream, transport_params, recovery, recovery.rtt, recovery.cc.new_reno, stream_sm, stream_sm.flow_control, crypto.{labels, initial, header_protection, retry}, cid_pool, key_update, lb_cid, multipath, pacer, path, path_mtu, idle_timeout, address_token, stateless_reset, stats, stats_prometheus, transport.{abstraction, batch_io, listener, pump}, api.{client, server, stream}}` & `connection_sm.{coalesce, dispatch, handshake_driver, keys, path_control, retry, rx, state, stream_assembler, tx}` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.quic.connection_sm.aead` | **unverified** | [core-tests/net/quic/connection_sm/aead](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic/connection_sm/aead) |

## Voir aussi {#see-also}

- [`core.net.h3` / `core.net.http3`](/fr/docs/stdlib/net/http3/) — HTTP/3 et QPACK superposés à QUIC.
- [`core.net.tls13`](/fr/docs/stdlib/net/tls/) — poignée de main TLS 1.3 transportée dans les trames `CRYPTO` de QUIC.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — framework serveur HTTP intégrant des points de terminaison QUIC/HTTP/3.

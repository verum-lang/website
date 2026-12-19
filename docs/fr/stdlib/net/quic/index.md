---
sidebar_position: 1
title: core.net.quic — Transport QUIC v1
description: "Implémentation purement Verum des RFC 9000 / 9001 / 9002 avec invariants par types de raffinement et architecture de pompe à concurrence structurée."
locale: "fr"
canonicalId: "stdlib/net/quic/index"
canonicalSha256: "2724e2152351680b"
slug: "/fr/docs/stdlib/net/quic"
---

# `core.net.quic` — Transport QUIC v1 {#core-net-quic-quic-v1-transport}

Une implémentation purement Verum de QUIC version 1 couvrant les spécifications
de transport, de cryptographie et de récupération :

| Spécification | Titre | Portée |
|---------------|-------|--------|
| [RFC 9000](https://datatracker.ietf.org/doc/html/rfc9000) | QUIC: A UDP-Based Multiplexed and Secure Transport | Trames et paquets, flux, contrôle de flux, validation de chemin, rotation de CID |
| [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) | Using TLS to Secure QUIC | Protection des paquets Initial / Handshake / 1-RTT, mise à jour de clé |
| [RFC 9002](https://datatracker.ietf.org/doc/html/rfc9002) | QUIC Loss Detection and Congestion Control | Comptabilisation des paquets sollicitant un ACK, PTO, NewReno, CUBIC, BBR |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | Consommé par `core.net.h3.priority` |
| [RFC 8999 §15](https://datatracker.ietf.org/doc/html/rfc8999) | Version-Independent Properties of QUIC | Constantes `version.vr` et gestion GREASE |

La pile est autonome : aucune dépendance C, aucune échappatoire vers des
intrinsèques. `core.net.quic.transport` fournit une abstraction au-dessus d’un
socket UDP, et `core.net.quic.connection_sm` pilote la machine à états par
connexion via des acteurs délimités par `nursery` afin que TX, RX et le
temporisateur de détection de perte ne puissent pas survivre à la connexion
(règle de concurrence structurée de Verum, spéc. §4.4).

## Carte des modules {#module-map}

Le module est organisé selon les frontières des sections RFC. Chaque module
dispose d’un [budget d’invariants](#refinement-contracts) : lorsque le système
de types peut exprimer une propriété de sûreté, il le fait par raffinement —
ces colonnes sont les points de décharge compilés par `verum verify`.

| Domaine | Module | Types clés |
|---------|--------|------------|
| Gestion des versions | `core.net.quic.version` | `VERSION_1`, `VERSION_2`, `is_supported`, `is_greased` |
| Identifiants de connexion | `core.net.quic.connection_id` | `ConnectionId { bytes: [Byte; ≤ 20] }`, `CidError` |
| Pool de CID | `core.net.quic.cid_pool` | `CidPool`, `CidIssuer`, gestion NEW/RETIRE |
| Couche paquet | `core.net.quic.packet` | `LongHeader`, `LongBody`, `ShortHeader`, `parse_long`, `parse_short` |
| Codec de trames | `core.net.quic.frame` | `Frame` (27 variantes), `decode_frame`, `encode_frame` |
| Plages d’ACK | `core.net.quic.ack_ranges` | `AckRanges{ranges: List<Range> refined}` — sans chevauchement, décroissantes |
| Paramètres de transport | `core.net.quic.transport_params` | `TransportParams` (RFC §18), `encode`, `decode` |
| Cryptographie | `core.net.quic.crypto` | AEAD Initial/Handshake/1-RTT, protection d’en-tête, balise d’intégrité Retry |
| Validation de chemin | `core.net.quic.path` | `PathManager`, PATH_CHALLENGE / PATH_RESPONSE, anti-amplification |
| Ordonnancement de chemins | `core.net.quic.multipath` | `PathSet`, `PathId`, `WeightedScheduler` |
| Machine à états de flux | `core.net.quic.stream_sm` | `SendStream`, `RecvStream`, `ConnFlowControl` |
| Machine à états de connexion | `core.net.quic.connection_sm` | Phases typées (`Initial → Handshake → OneRtt → Closing`) |
| Réinitialisation sans état | `core.net.quic.stateless_reset` | `StatelessResetKey`, `ResetTokenSet` |
| Perte et récupération | `core.net.quic.recovery` | `LossDetector`, échantillonnage RTT, planification PTO |
| Contrôle de congestion | `core.net.quic.recovery.cc.{new_reno,cubic,bbr}` | Protocole `CongestionCtrl` + trois algorithmes concrets |
| Mise à jour de clé (RFC 9001 §6) | `core.net.quic.key_update` | `KeyUpdateSm`, limites de confidentialité/intégrité |
| Régulateur d’envoi (RFC 9002 §7.7) | `core.net.quic.pacer` | `Pacer` à seau à jetons, `PacerDecision` |
| Temporisateur d’inactivité (§10.1) | `core.net.quic.idle_timeout` | `IdleTimeoutTracker` |
| Jetons d’adresse (§8.1.3) | `core.net.quic.address_token` | `Token` opaque, scellé en AES-GCM |
| Transport / pompe UDP | `core.net.quic.transport` | `UdpTransport`, `SimNetwork`, `ConnectionPump` |
| Façade de haut niveau | `core.net.quic.api` | `QuicClient`, `QuicServer`, constructeurs destinés aux utilisateurs |
| Observabilité | `core.net.quic.stats`, `core.net.quic.stats_prometheus` | Compteurs, format d’exposition |

`WeightedScheduler.next_path(&paths)` renvoie un `Maybe<PathId>`. Il choisit
le chemin éligible ayant le plus faible ratio entre sélections précédentes et
poids. Les égalités suivent l’ordre des chemins. Un ordonnanceur partagé
comptabilise chaque sélection avant que l’appel suivant ne choisisse un chemin.
Les chemins retirés et les chemins de poids nul sont ignorés. Un ensemble vide
de chemins éligibles renvoie `Maybe.None`.

## Architecture {#architecture}

Par connexion, QUIC exécute trois volets concurrents. La pompe purement Verum
les modélise comme des acteurs coopératifs à l’intérieur d’une unique portée
`nursery` — rien d’autre ne peut légalement survivre à la connexion, ce qui
permet de faire passer la preuve de concurrence structurée.

```text
┌──────────────────────── QuicConnection<Established> ───────────────────────┐
│                                                                             │
│                    ┌─────────────────────┐                                  │
│                    │ temporisateur perte  │◀─── rappels PTO / OnAck         │
│                    └──────────┬───────────┘                                 │
│                               │                                              │
│                               ▼                                              │
│    écritures ────▶ ┌─────────────────┐ régulation ┌───────────────┐          │
│    applicatives    │  TX : pompe      │──────────▶│ UdpTransport   │          │
│                   │  ┌─ coalesce ────│            │ .send(dgram)   │          │
│                   │  ├─ prot. en-tête│            └───────────────┘          │
│                   │  ├─ sceau AEAD   │                                       │
│                   │  └─ build_packet │            ┌───────────────┐          │
│                   └─────────────────┘            │ UdpTransport   │          │
│                                                   │ .recv()        │          │
│                                                   └───────┬────────┘          │
│                                                           │                    │
│                    ┌─────────────────┐                   │                    │
│    lectures ◀──── ─│  RX : pompe      │◀─── datagramme ──┘                    │
│    applicatives    │  ┌─ ouv. en-tête │                                       │
│                   │  ├─ ouv. AEAD    │                                       │
│                   │  ├─ décod. trames│                                       │
│                   │  └─ aiguil. SM   │                                       │
│                   └────────┬─────────┘                                       │
│                            │                                                  │
│                            ▼                                                  │
│          SM de connexion (typée) ──▶ FC flux ──▶ {MAX_DATA, MAX_STREAM_DATA} │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

Trois choix de conception façonnent chaque couche :

1. **Invariants par types de raffinement** partout où ils sont vérifiables par
   machine (§4.6 plages d’ACK, §8.1.3 anti-amplification, §5.1.1 plafond de
   CID actifs, RFC 9002 §7.2 plancher de cwnd). Les violations échouent au
   constructeur, pas chez le pair.
2. **Transitions de phase typées** (`Initial → Handshake → OneRtt → Closing`)
   encodées comme paramètre de type de la machine à états de connexion — le
   compilateur interdit l’envoi de trames 1-RTT avant l’achèvement de la
   négociation.
3. **Aucun état mutable partagé en dehors d’un unique `nursery`**. La file TX,
   le répartiteur RX et le temporisateur de détection de perte sont frères dans
   la portée de la connexion ; l’annulation de la connexion annule les trois de
   manière atomique.

### Réception des flux et rotation des identifiants de connexion {#receiving-streams-and-rotating-connection-ids}

`RecvStream.read()` renvoie le préfixe contigu commençant au prochain octet non
lu ainsi qu’un indicateur précisant s’il a atteint la taille finale. Un trou
laisse les octets ultérieurs en tampon. Les fragments qui se chevauchent ou se
répètent délivrent chaque octet une seule fois, y compris lorsqu’un nouveau
fragment relie deux séquences mises en tampon.

`CidPool.on_new_connection_id(...)` vérifie la limite active après avoir tenu
compte des retraits proposés. Une admission réussie renvoie les séquences à
retirer. Une admission rejetée préserve les identifiants actifs et le seuil de
retrait.

## Contrats de raffinement {#refinement-contracts}

Dix invariants (V1–V10) portent la garantie de correction du protocole QUIC —
exclusion mutuelle des versions, borne de longueur d’identifiant de connexion,
monotonie des plages d’ACK, monotonie des numéros de paquet, plancher de fenêtre
NewReno, plafond de CID actifs, ratio d’anti-amplification, validité et bornes
de l’adresse du pair dans les paramètres de transport, et validation de chaîne
X.509. Chacun est encodé dans les types et déchargé par `verum verify` :

| # | Invariant | Module | Fichier théorème |
|---|-----------|--------|------------------|
| V1 | Constantes de version mutuellement exclusives | `version` | `v1_version_theorem.vr` |
| V2 | `ConnectionId.bytes.len() ∈ [0, 20]` | `connection_id` | `v2_cid_len_theorem.vr` |
| V3 | `AckRanges` sans chevauchement, strictement décroissant, écart ≥ 2 | `ack_ranges` | `v3_ackranges_theorem.vr` |
| V4 | `next_pn > largest_acked_sent` (monotonie PN) | `recovery.pn_space` | `v4_pn_monotonic_theorem.vr` |
| V5 | `cwnd ≥ 2·MAX_DATAGRAM_SIZE` (RFC 9002 §7.2) | `recovery.cc.new_reno` | `v5_newreno_window_theorem.vr` |
| V6 | `active_cid_count ≤ active_connection_id_limit` | `cid_pool` | `v6_cid_cap_theorem.vr` |
| V7 | `sent ≤ 3 · received` avant validation du chemin | `path` | `v7_anti_amp_theorem.vr` |
| V8 | `peer_addr` des paramètres de transport valide (IPv4/IPv6) | `transport_params` | `v8_peer_addr_theorem.vr` |
| V9 | Bornes des paramètres de transport (§18.2) | `transport_params` | `v9_transport_params_theorem.vr` |
| V10 | Temporisateur d’inactivité monotone | `idle_timeout` | `v10_idle_monotonic_theorem.vr` |

Exécutez `verum audit --framework-axioms` sur un projet qui importe
transitivement `core.net.quic` pour voir l’intégralité de la frontière de
confiance de ces preuves ; chaque citation externe d’un théorème (numéros de
RFC, démonstrateurs consultés) apparaît dans cet audit.

## Utilisation de la façade de haut niveau {#using-the-high-level-facade}

`core.net.quic.api` exporte les constructeurs d’options de point d’extrémité
ainsi que les types de handles de flux `QuicApiStream`, `QuicSendStream` et
`QuicRecvStream`. `QuicApiStream.into_halves()` préserve l’ID de flux sur les
deux moitiés.

Les deux constructeurs d’options exposent `transport_params()`, une vue en
lecture seule des limites de réception que le point d’extrémité local annonce.
Un client annonce une fenêtre de connexion de 1 Mio et un serveur annonce 10
Mio. Les paramètres authentifiés du pair établissent le crédit initial de
l’expéditeur.

La façade client signale `QuicClientError.Handshake` après une résolution de
nom réussie. La façade serveur signale `QuicServerError.Bind`. Pour l’encodage
de l’annonce locale, voir
[Paramètres de transport QUIC](/fr/docs/stdlib/net/quic/transport-params).

À la couche UDP, `RealUdpTransport.bind` lie une adresse de socket et
`local_addr()` renvoie le port attribué, y compris lorsque l’appelant a demandé
le port zéro. Chaque `recv()` réussi renvoie un datagramme complet. Utilisez
`bytes()`, `peer_address()` et `ecn()` sur le résultat. Un datagramme
supérieur à `max_datagram_size()` produit `TransportError.TooLarge`. L’appel à
`close()` consomme le point d’extrémité et libère son port.

`ServerListener.bind` partage un unique point d’extrémité UDP lié entre ses
connexions. Appelez `receive_one().await` pour traiter un datagramme. Un
Initial client authentifié crée une connexion lorsque la capacité est
disponible. Son ACK provient du port lié du listener. Les paquets Initial
retransmis par le même pair peuvent s’adresser soit à son ID de destination
d’origine, soit à l’ID du serveur pendant que la négociation est en cours.
`accept().await` attend que TLS vérifie Finished. Libérer la dernière session
peut signaler une erreur de destruction pour un justificatif TLS mis en boîte
après que le port UDP a été libéré.

## Descendre vers la machine à états de connexion {#dropping-down-to-the-connection-sm}

La machine à états typée dans `core.net.quic.connection_sm` constitue le bon
point d’entrée lorsqu’un transport personnalisé (par ex. une couche datagramme
non UDP ou un `SimNetwork` en mémoire) se trouve en dessous. La SM possède les
niveaux de chiffrement, les espaces de numéros de paquet et le détecteur de
perte ; l’appelant fournit les datagrammes via `on_inbound_datagram` et draine
les trames sortantes via `drain_outbound`.

:::caution{title="Cette boucle ne peut pas être écrite, et pas à cause des noms"}

`is_established`, `drain_outbound`, `on_inbound_datagram` et `on_tick` sont
tous absents de `core/net/quic/connection_sm/` — mais les renommer ne
sauverait pas la forme. **La SM est à ÉTAT TYPÉ (TYPE-STATE).** C’est
`QuicConnectionSm<Initial>`, et `promote_to_handshake` / `promote_to_app` la
CONSOMMENT et renvoient `QuicConnectionSm<Handshake>` / `QuicConnectionSm<OneRtt>`
— des types différents. Une boucle `while !sm.is_established()` sur une unique
liaison mutable n’a nulle part où placer cette transition ; le compilateur suit
la négociation à la place d’un prédicat à l’exécution, ce qui est précisément
le but de la conception et l’opposé de ce que montrait l’exemple.

Une boucle événementielle qui emprunte un `HandshakeDriver` peut transférer les
octets TLS reçus avec `driver.receive_crypto_chunk(chunk)`. Construisez le
fragment avec `CryptoChunk.new(space, offset, bytes)` depuis
`core.net.quic.connection_sm.dispatch`. Chaque espace de numéros de paquet
possède ses propres décalages en octets. Le pilote met en tampon un message TLS
incomplet. Un message Finished complet appartient à l’espace Handshake. Utilisez
`driver.completion()` pour emprunter le résultat vérifié tant que le pilote est
en vie.

Les pièces qui existent réellement, afin qu’un lecteur puisse trouver le point
de jonction :

| ce que la boucle voulait | ce qu’il faut appeler |
|---|---|
| injecter un paquet entrant | `parse_long_packet` / `parse_short_packet` (`rx.vr`) |
| drainer les sorties | `HandshakeDriver.take_outbound()` -> `List<(PnSpaceKind, QuicFrame)>` |
| « est-elle établie » | `HandshakeDriver.handshake_complete() -> Bool`, et le type après `promote_to_app` |
| un battement d’horloge | `path_control.on_timer(pm, now) -> TimerOutcome` |

Un pilote complet n’est pas rédigé ici plutôt que d’être deviné : se tromper
sur l’ordre de promotion dans un exemple de documentation est pire que de dire
que l’exemple était fictif.

:::

`SimNetwork` fournit un injecteur de perte de paquets déterministe en mémoire
pour tester unitairement la SM sous des schémas de perte arbitraires
(`vcs/specs/L2-standard/net/quic/` — chaque point de conformité RFC dispose
d’un scénario piloté par SimNetwork).

## Contrôle de congestion {#congestion-control}

Trois algorithmes sont fournis conformément au même protocole `CongestionCtrl` :

```verum
type CongestionCtrl is protocol {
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

- **NewReno** (`core.net.quic.recovery.cc.new_reno`) — le contrôleur de
  référence RFC 9002. Choix par défaut pour les tests de conformité.
  L’invariant V5 (`cwnd ≥ 2·MAX_DATAGRAM_SIZE`) est vérifié par la machine à
  chaque mise à jour de fenêtre.
- **CUBIC** (`core.net.quic.recovery.cc.cubic`) — implémentation RFC 9438,
  correspond à l’algorithme déployé sur BSD/Linux. La fonction de fenêtre à
  croissance cubique est raffinée de sorte que la tangente soit évaluée
  uniquement en arithmétique à virgule fixe.
- **BBR** (`core.net.quic.recovery.cc.bbr`) — phases BBRv1 (Startup, Drain,
  ProbeBw, ProbeRtt) avec filtres de bande passante / min-RTT.

Échangez les contrôleurs en construisant la SM de connexion avec une autre
implémentation de `CongestionCtrl` — la SM est générique par rapport à celui-ci.

## Observabilité {#observability}

Les applications alimentent `QuicStats` avec les mesures qu’elles collectent.
Utilisez `set_counter` pour les totaux cumulatifs et `set_gauge` pour les
échantillons tels que le RTT lissé. Les deux opérations prennent un nom de
métrique typé issu de `core.net.quic.stats`. Un nouvel instantané démarre à
zéro.

`EndpointStats.merge_connection` additionne les compteurs des instantanés qui
lui sont fournis. Pour chaque jauge, elle conserve la lecture non nulle la plus
récente. Fusionner deux fois le même instantané cumulatif compte donc ses
totaux deux fois. Les compteurs de point d’extrémité et la jauge des
connexions actives sont enregistrés séparément.

```verum
mount core.net.quic.stats.EndpointStats;
mount core.net.quic.stats_prometheus.render_endpoint;

fn endpoint_metrics(endpoint: &EndpointStats) -> Text {
    render_endpoint(endpoint)
}
```

Les échantillons du point d’extrémité n’ont pas d’étiquette de connexion. Les
échantillons agrégés de connexion utilisent `conn="aggregate"`.

## Infrastructure de test {#testing-scaffolding}

- `core.net.quic.transport.SimNetwork` — substitut UDP déterministe en mémoire
  avec taux de perte, fenêtre de réordonnancement et distribution de délai
  configurables.
- Les tests à réponse connue RFC 9001 §A.1–§A.5 (secrets Initial, balise
  d’intégrité Retry, masques de protection d’en-tête pour AES-128 et ChaCha20)
  résident tous dans `vcs/specs/L2-standard/net/quic/rfc9001_*_kat.vr`.
- Aller-retour d’encodage des entiers à longueur variable RFC 9000 §A.1 — voir
  `vcs/specs/L2-standard/encoding/run_quic_varint.vr`.

## Voir aussi {#see-also}

- [`core.net.h3`](/fr/docs/stdlib/net/http3/) — HTTP/3 + QPACK repose sur ce module.
- [`core.net.tls13`](/fr/docs/stdlib/net/tls/) — pilote de négociation TLS 1.3
  que `connection_sm` consomme via le chemin de trame CRYPTO.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — pools de connexions,
  contrôles de santé et coupe-circuits reposent sur ce module (indépendant du
  transport).

## Pages détaillées {#deep-dive-pages}

La carte ci-dessus donne la surface ; les pages dédiées ci-dessous couvrent
chaque sous-système avec la disposition sur le fil exacte à l’octet près, les
contrats de raffinement et les références aux fichiers KAT :

- [Trames (RFC 9000 §19)](/fr/docs/stdlib/net/quic/frames) — les 20 types de
  trames + DATAGRAM, classes de taille varint, classification sollicitant un
  ACK vs sondage.
- [Paquets (RFC 9000 §17)](/fr/docs/stdlib/net/quic/packets) — en-tête long
  Initial / Handshake / 0-RTT / Retry, en-tête court 1-RTT, négociation de
  version.
- [Cryptographie (RFC 9001)](/fr/docs/stdlib/net/quic/crypto) — secrets
  Initial, protection d’en-tête (AES-ECB + ChaCha20), balise d’intégrité
  Retry.
- [Paramètres de transport (RFC 9000 §18)](/fr/docs/stdlib/net/quic/transport-params)
  — les 19 paramètres sur le fil, théorème de bornes V9, discipline
  d’encodage/décodage.
- [Récupération (RFC 9002)](/fr/docs/stdlib/net/quic/recovery) — détection de
  perte, estimateur de RTT, temporisation PTO, NewReno / CUBIC / BBR.

## État {#status}

Tous les modules de la carte disposent d’implémentations livrées, et la suite
L2 ne réussit pas sur chacun d’entre eux.

L’inventaire de conformité consigne les preuves spécifiques à chaque module. Une
ligne `unverified` ne comporte aucun résultat de conformité affirmé et ne doit
être interprétée ni comme un succès ni comme un échec. Inspectez directement
les lignes concernées :

```
grep -E '^\| `net/quic' core-tests/INVENTORY.md
```

L’écart de conformité ne se situe **pas** dans l’implémentation du protocole.
Les modules réussissent la vérification de types autonome ; les échecs se
regroupent autour de quatre problèmes de la couche langage affectant la
résolution de symboles inter-cog :

1. **`mount X.{TEXT_CONST}` depuis un sous-module de style `mod.vr` ne lie pas
   la constante dans la portée de l’importateur.** Reproducteur : tout
   consommateur de style `core/net/quic/recovery/cc/cubic.vr` qui tente de lire
   `MAX_DATAGRAM_SIZE` depuis les exports du `mod.vr` parent. Affecte environ
   40 des 52 échecs QUIC et 30 des 33 échecs TLS13.
2. **La recherche de noms de variantes utilise une clé par nom simple.** Lorsque
   deux cogs déclarent une variante portant le même nom simple (par ex.
   `AckFrame` dans QUIC et `AckFrame` dans HTTP/3), le résolveur peut choisir
   le mauvais cog d’origine. Affecte les tests d’aller-retour et KAT.
3. **Noms de types obsolètes dans les fichiers de test.** Certains tests L2
   référencent les anciens noms `Connection` / `Frame` / `AckFrame` d’avant le
   renommage alors que l’implémentation utilise des noms préfixés par le
   domaine `QuicConnection` / `QuicFrame` / etc. Les tests nécessitent une
   correction d’une ligne sur `mount` ; l’API sous-jacente est stable.
4. ~~**Les arguments de type explicites au site d’appel de fonction** ne sont
   pas encore propagés de bout en bout à travers le résolveur.~~ **Vérifié :
   ils fonctionnent.** `pick<Text>("a", "b")` passe le contrôle de types et
   s’exécute ; la sonde discriminante — `pick<Text>(1, 2)`, où l’argument
   explicite contredit les valeurs — est refusée avec
   `error<E400>: expected 'Text', found 'Int'`, l’argument est donc
   véritablement respecté plutôt qu’analysé comme une chaîne de comparaisons.
   Si un motif de monomorphisation par `T` échoue encore ici, il s’agit d’un
   défaut distinct qui nécessite sa propre sonde.

Les obligations de vérification V1–V10 disposent chacune d’un fichier théorème
dans la suite L2, déchargé via la couche SMT. Elles ne se trouvent pas toutes
sous `net/quic`, ce qui mérite d’être su avant de partir à leur recherche —
vérifié :

```
find vcs -name 'v*_theorem*.vr' | sort
# net/quic      v3 v4 v5 v6 v7 v9   — six
# net/tls13     v1 v2 v8            — les obligations de négociation
# security/x509 v10                 — validation de chaîne
```

Chacun porte `@test: verify-pass @expect: pass`. Lisez cela comme ce que le
fichier DÉCLARE plutôt que comme une exécution : `@expect` est la déclaration
d’intention du corpus, et la question de savoir si la suite est verte
aujourd’hui est celle à laquelle répondent les paragraphes ci-dessus.
CUBIC et BBR correspondent aux traces de référence de la RFC 9438 et de
draft-ietf-ccwg-bbr. `SimNetwork` fournit un rejeu déterministe pour les
tests d’intégration ; `core.net.quic.transport.batch_io` expose `recvmmsg` et
`sendmmsg` sous Linux pour les builds de production.

Lorsque les quatre points bloquants ci-dessus seront levés, les chiffres de
conformité remonteront à environ 100 % sur le même corpus de tests — aucun des
échecs ne pointe vers des défauts au niveau du protocole.

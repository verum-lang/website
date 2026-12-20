---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: Implémentation en Verum pur des RFC 8446, RFC 8449 et RFC 8879 avec phases de poignée de main typées, transcriptions prouvées par raffinement et invariants de session vérifiés par SMT.
locale: "fr"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "fb7f6e44c9f61070"
slug: "/fr/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

Une implémentation de TLS 1.3 en Verum pur qui sous-tend la façade de flux de
haut niveau [`core.net.tls`](/fr/docs/stdlib/net#tls-transport) (`TlsStream`,
`TlsConfig` et `SystemCerts` avec chargement de `SSL_CERT_FILE` et des paquets
CA de la plateforme) grâce à un pipeline entièrement typé et vérifié par
raffinement. Le module suit ces spécifications :

| Spéc. | Titre | Périmètre |
|-------|-------|-----------|
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | The Transport Layer Security (TLS) Protocol Version 1.3 | Couche d'enregistrement, poignée de main, calendrier de clés, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Couverture KAT au niveau de l'octet |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Extension `max_fragment_length` |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | Certificate Compression | Interopérabilité avec la compression brotli / zstd |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitive du calendrier de clés |
| [RFC 9147 §4.2](https://datatracker.ietf.org/doc/html/rfc9147) | DTLS 1.3 early-data semantics | Référencé de manière croisée par le 0-RTT QUIC |

La conception de TLS 1.3 en Verum s'écarte délibérément des implémentations
miroirs du fil sur deux points :

1. **Phases de poignée de main typées** — la valeur de session porte son état
   de poignée de main comme paramètre de type. Passer de `Handshaking` à
   `Established` est une transition de type, pas une vérification à l'exécution.
2. **Empreinte de transcription comme paramètre dépendant** — chaque message de
   poignée de main est indexé par l'empreinte de préfixe à laquelle il doit
   être ajouté, de sorte que les bogues de discordance de transcription (par ex.
   de type Lucky-13) deviennent des erreurs de compilation plutôt que des
   interruptions protocolaires à l'exécution.

## Carte des modules {#module-map}

| Domaine | Module | Types clés |
|---------|--------|------------|
| Couche d'enregistrement | `core.net.tls13.record` | `RecordAead`, `ContentType`, `ProtectedRecord` |
| Calendrier de clés | `core.net.tls13.keyschedule.{derive_secret, schedule}` | `EarlySecret`, `HandshakeSecret`, `MasterSecret` |
| Pilote de poignée de main | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `HandshakeDriver` |
| Session typée | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress` |
| Suites cryptographiques | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind` |
| Groupes nommés | `core.net.tls13.named_group` | `NamedGroup`, `Curve25519`, `P256`, `P384`, `P521` |
| Schémas de signature | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list` |
| Extensions | `core.net.tls13.handshake.extension` | `Extension`, SNI, ALPN, KeyShare, EarlyData, … |
| Alertes | `core.net.tls13.alert` | `Alert`, `AlertLevel`, `AlertDescription` |
| 0-RTT / reprise | `core.net.tls13.handshake.{early_data, psk, ticket_issuer}` | `EarlyKeys`, `PskIdentity`, `ClientSession` |
| Auth. post-poignée de main | `core.net.tls13.handshake.post_handshake_auth` | `PostHandshakeAuthExt`, déclencheur CertificateRequest |
| Anti-rejeu | `core.net.tls13.handshake.zero_rtt_antireplay` | `AntiReplayCache`, filtre de Bloom + registre de frappe |
| Délestage kTLS | `core.net.tls13.record.ktls` | Couche d'enregistrement délestée dans le noyau Linux 5.x |

## Flux d'une session typée {#typed-session-flow}

Construisez une configuration client avec un magasin de confiance applicatif,
une valeur CSPRNG fraîche de 32 octets pour ClientHello.random, ainsi que les
groupes, suites cryptographiques, schémas de signature et protocoles ALPN à
proposer.

```verum
mount core.net.tls13.handshake.client_sm.Tls13ClientConfig;
mount core.net.tls13.cipher_suite.CipherSuite;
mount core.net.tls13.named_group.NamedGroup;
mount core.net.tls13.sig_scheme.SignatureScheme;
mount core.net.tls13.error.TlsError;
mount core.security.x509.TrustStore;

fn client_config(name: Text, trust: TrustStore, random: [Byte; 32])
    -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(name, trust, random, [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256], [SignatureScheme.Ed25519Scheme], [])
}
```

`TlsClient.new(config)` démarre la poignée de main et renvoie la session en
cours de négociation ainsi que ses octets ClientHello sortants. Passez un
message de poignée de main décodé à `progress`. Appelez `take_pending()` sur la
session renvoyée par `Progress.Continue` ou `Progress.Done`. Elle transfère en
une seule fois les messages de poignée de main en attente. Le dernier vol du
client inclut Finished. La couche d'enregistrement doit protéger ce message avec
la clé de trafic de poignée de main client avant d'envoyer des données
applicatives. [RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)

Un client ou serveur établi expose `write` et `recv`.
`TlsServer<Closed>.connected_summary()` prête le résumé de la négociation pour
la durée de vie du serveur fermé. La dérivation du partage de clé X25519
(`verum.x25519.scalar_mult`) comme la signature et la vérification Ed25519
(`core.security.ecc.ed25519`) s’exécutent sans bibliothèques cryptographiques
externes en C.

## Calendrier de clés (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Le calendrier de clés est une chaîne HKDF linéaire. Chaque dérivation est une
fonction distincte de sorte qu'une erreur d'étiquetage d'un secret (par ex.,
dériver le secret `c hs traffic` depuis `server_handshake_secret`) est
interceptée par le système de types :

```text
zero_salt                        PSK (ou zéro)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              early_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c e      c hs        e exp
     traffic   master       master
                 │
          Derive-Secret
                 │
              ECDHE(e, s)
                 │
       HKDF-Extract(., .)
                 │
          handshake_secret
                 │
          ┌──────┼──────────┐
          │      │          │
        c hs    s hs         ...
       traffic traffic
                 │
              zero_salt
                 │
        HKDF-Extract
                 │
          master_secret
                 │
          ┌──────┼──────────┐
          │      │          │
     c ap     s ap        exp
    traffic  traffic     master
```

Les trois points d'entrée (`early_secret`, `handshake_secret`,
`master_secret`) sont des types distincts ; `derive_secret` est paramétrique par
module sur la fonction de hachage (`Sha256`, `Sha384`).

## Contrats de raffinement (V1–V9) {#refinement-contracts-v1-v9}

Invariants encodés au niveau des types et déchargés par `verum verify` :

| # | Invariant | Module |
|---|-----------|--------|
| V1 | Séquence d'enregistrement monotone (par direction) | `record` |
| V2 | Nonce AEAD = IV statique xor compteur de séquence (§5.3) | `record` |
| V3 | `SignatureScheme.default_offer_list()` distincte + non vide | `sig_scheme` |
| V4 | `CipherSuite.aead_kind()` correspond au type de hachage (invariant de triplet TLS 1.3) | `cipher_suite` |
| V5 | L'empreinte de transcription s'étend de manière monotone | `handshake.transcript` |
| V6 | CertificateRequest d'auth. post-poignée de main autorisé à 0 ou plusieurs positions | `handshake.post_handshake_auth` |
| V7 | La fenêtre anti-rejeu `(psk_id, ClientHello hash)` ne rétrécit jamais | `handshake.zero_rtt_antireplay` |
| V8 | Les niveaux d'alerte (`Warning`/`Fatal`) épuisent l'énumération des descriptions | `alert` |
| V9 | Limites de rotation de clé ≥ limite de confidentialité | partagé avec `key_update` QUIC |

Chaque invariant dispose d'un fichier de théorème sous
`vcs/specs/L2-standard/net/tls13/`. Les preuves reposent sur l'axiomatisation
de HKDF par rapport à sa spécification RFC 5869 (visible via
`verum audit --framework-axioms`).

## 0-RTT / reprise {#0-rtt-resumption}

Un serveur peut envoyer un NewSessionTicket après avoir reçu le Finished du
client. Sur un client établi, `recv` rend le dernier événement post-poignée de
main disponible via `last_post_handshake()`. Lorsque cet événement est
`NewSession(ticket)`, l'appelant possède le ticket. Récupérez-le avant de
traiter le message post-poignée de main suivant ou de fermer la session.
`close` efface cet événement. [RFC 8446 §4.6.1](https://www.rfc-editor.org/rfc/rfc8446#section-4.6.1)

`TlsClient.new(config)` démarre une poignée de main fraîche. Présenter un
ticket enregistré et envoyer des données applicatives précoces requièrent un
constructeur de client repris, que l'API publique ne fournit pas.

Le serveur doit appliquer la protection anti-rejeu. `zero_rtt_antireplay`
propose deux stratégies — tickets à usage unique (brûlés dès le premier usage)
et déduplication par filtre de Bloom sur `(psk_id, ClientHello-hash)` — selon
la RFC 8446 §8.

## Authentification post-poignée de main (RFC 8446 §4.6.2) {#post-handshake-authentication-rfc-8446-4-6-2}

`post_handshake_auth.PostHandshakeAuthExt` permet au serveur d'émettre un
`CertificateRequest` à tout moment après la fin de la poignée de main. La
session typée porte un paramètre fantôme `HasClientAuth` qui bascule dès que le
client envoie son message `Certificate` post-poignée de main, de sorte que la
couche applicative puisse affirmer `client.is_authenticated()` dans un contexte
typé par raffinement.

## Délestage kTLS {#ktls-offload}

`core.net.tls13.record.ktls` expose une couche d'enregistrement délestée dans
le noyau Linux 5.x : une fois la poignée de main terminée,
`TlsClient<Established>` peut confier ses clés de trafic au noyau via
`setsockopt(TLS_TX)` / `setsockopt(TLS_RX)`. Les appels `write`/`read`
ultérieurs passent alors par de simples E/S `TcpStream` — le noyau applique
l'AEAD. Cela économise une copie sur le plan de données sans affaiblir les
garanties de la machine à états TLS 1.3 (la poignée de main, la rotation de
clés, les alertes et l'authentification post-poignée de main restent toutes en
Verum).

## Tests {#testing}

- Traces RFC 8448 au niveau de l'octet :
  `vcs/specs/L2-standard/net/tls13/rfc8448_*.vr` (§3, §4, §5, §6, §7).
- Des tests d'alerte exercent chaque description d'alerte aux deux niveaux.
- Des tests unitaires du cache anti-rejeu simulent des filtres de Bloom à
  10⁶ entrées et vérifient le taux de faux positifs.

## Pages détaillées {#deep-dive-pages}

- [Machine à états de poignée de main (RFC 8446 §4)](/fr/docs/stdlib/net/tls/handshake) — progression
  client / serveur à états typés, les 10 messages de poignée de main,
  repliement de l'empreinte de transcription + réinitialisation HRR, MAC
  Finished, contexte CertificateVerify.
- [Extensions (RFC 8446 §4.2)](/fr/docs/stdlib/net/tls/extensions) — catalogue complet avec
  format sur le fil : SNI, ALPN, key_share, supported_versions, PSK,
  early_data, signature_algorithms(_cert), cookie, status_request,
  record_size_limit, quic_transport_parameters.
- [Calendrier de clés (RFC 8446 §7)](/fr/docs/stdlib/net/tls/keyschedule) — HKDF-Expand-Label,
  Derive-Secret, la chaîne early → handshake → master, théorèmes V1/V2.
- [Couche d'enregistrement (RFC 8446 §5)](/fr/docs/stdlib/net/tls/record-layer) — en-tête externe
  TLSPlaintext, TLSInnerPlaintext, scellement/ouverture AEAD, construction du
  nonce, monotonie V8.

## Voir aussi {#see-also}

- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — QUIC consomme `tls13.handshake` via
  des trames CRYPTO ; l'interface `session` est réutilisée.
- [`core.net.h3`](/fr/docs/stdlib/net/http3/) — HTTP/3 négocié par ALPN repose dessus.
- [`core.security`](/fr/docs/stdlib/security/overview) — validation de chaîne
  de certificats (`TrustStore.verify(...)`) et primitives de chiffrement /
  AEAD / KDF consommées par le calendrier de clés.

## Statut {#status}

Le chemin complet de poignée de main (1-RTT + 0-RTT) + la reprise + HRR sont
livrés. L'authentification post-poignée de main côté serveur est câblée ;
l'anti-rejeu est livré sous forme de deux stratégies indépendantes (filtre de
Bloom + horloge monotone).

La conformité L2 ne réussit pas sur l'ensemble du module. Consultez les audits
par module et l'inventaire de conformité pour connaître la surface testée ;
aucun taux de réussite global sur le module n'est revendiqué ici.

L'écart ne se situe **pas** dans le code du protocole TLS : tous les modules
d'implémentation passent la vérification de types de manière autonome, les
théorèmes V1 / V2 / V8 se déchargent toujours via la couche SMT, et les vecteurs
de référence RFC 8448 (`rfc8448_simple_1rtt`, `rfc8448_hrr_appendix_c`,
`rfc8448_resumed_appendix_b`) calculent les secrets intermédiaires corrects
lorsqu'ils sont exécutés comme scripts autonomes.

Les 33 échecs se regroupent dans les quatre mêmes problèmes de résolution de
symboles inter-cog décrits dans la section de statut de QUIC :

1. `mount X.{TEXT_CONST}` depuis un sous-module de style `mod.vr` ne lie pas la
   constante — affecte les constantes d'étiquette par étape de poignée de main
   (`LABEL_CLIENT_IN`, `LABEL_QUIC_KEY`, `LABEL_FINISHED`, etc.).
2. Indexation par nom simple des noms de variantes — affecte les constructeurs
   d'étiquettes d'extension qui partagent des noms entre `tls13.extension` et
   `tls13.handshake.messages`.
3. Noms de types obsolètes — quelques fichiers KAT font référence à des types
   antérieurs à leur renommage.
4. Arguments de type explicites au site d'appel — affecte les assistants
   génériques qui prennent `T` et doivent appeler `T.from_bytes(...)`.

Lorsque ces problèmes du compilateur seront résolus, la suite TLS reviendra dans
la bande des 100 % sur le même corpus de tests.

L'audit (discipline en temps constant sur la comparaison des secrets, mise à
zéro à la destruction pour les octets secrets, prévention de rétrogradation,
RNG sûr, protection anti-rejeu 0-RTT, robustesse aux entrées malformées,
surface DoS) est documenté séparément et ses six points suivis sont tous clos.

---
sidebar_position: 1
title: core.net.tls13 — TLS 1.3
description: "Implémentation en Verum pur des RFC 8446, RFC 8449 et RFC 8879 avec phases de poignée de main typées, calendrier de clés HKDF linéaire et primitives X25519/Ed25519 en Verum pur."
status: partial
status_detail: "Les sous-modules de points de code (alert, cipher_suite, named_group, sig_scheme, version) sont stables sous l’interpréteur ; la suite chapeau tls13 et les suites cert_compress, error, handshake.{client_sm, codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}, keyschedule.{derive_secret, hkdf_label, schedule}, record.{aead, content_type, fragment, plaintext} et session.state bénéficient d’une couverture partielle sous l’interpréteur ; la parité AOT native nécessite une validation séparée."
locale: "fr"
canonicalId: "stdlib/net/tls/index"
canonicalSha256: "7571ed08390bb4f3"
slug: "/fr/docs/stdlib/net/tls"
---

# `core.net.tls13` — TLS 1.3 {#core-net-tls13-tls-1-3}

`core.net.tls13` est le moteur de protocole TLS 1.3 en Verum pur de Verum (**Anneau 5 — domain** dans `core/rings.toml`). Il sous-tend la façade de flux de haut niveau [`core.net.tls`](/fr/docs/stdlib/net#tls-transport) (`TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` et `SystemCerts` avec chargement de `SSL_CERT_FILE` et des paquets CA de la plateforme) sans nécessiter de bibliothèques TLS C externes.

## Choisir une couche TLS 1.3 {#choosing-a-tls13-layer}

| Besoin | Module(s) | Types principaux et points d’entrée |
| --- | --- | --- |
| Sockets client/serveur TLS de haut niveau avec CA racines du système | [`core.net.tls`](/fr/docs/stdlib/net#tls-transport) | `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor`, `SystemCerts` |
| Sessions client/serveur sans E/S typées (`Handshaking` → `Established` → `Closed`) | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Progress`, `ServerProgress` |
| Machines à états de poignée de main RFC 8446 directes, extensions et routage SNI | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `Tls13ClientConfig`, `ServerConfig`, `ExactMatchResolver` |
| Calendrier de clés HKDF linéaire et hachage de transcription | `core.net.tls13.keyschedule` | `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Protection d’enregistrements, tramage et négociation de chiffrement/groupe/signature | `core.net.tls13.{record, cipher_suite, named_group, sig_scheme}` | `AeadState`, `TlsPlaintext`, `CipherSuite`, `NamedGroup`, `SignatureScheme` |
| Données précoces 0-RTT, tickets de session et protection anti-rejeu | `core.net.tls13.handshake.{early_data, psk, resumption, zero_rtt_antireplay}` | `EarlyKeys`, `ClientSession`, `ReplayCache`, `ReplayGuard` |

## Démarrage rapide {#quick-start}

Négociez une suite de chiffrement TLS 1.3 et validez la capacité de signature Ed25519 sans ouvrir de socket réseau :

```verum
mount core.net.tls13.cipher_suite.{CipherSuite, select_server_suite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let client_suites: List<CipherSuite> = [
        CipherSuite.TlsAes128GcmSha256,
        CipherSuite.TlsChaCha20Poly1305Sha256,
    ];
    let server_suites: List<CipherSuite> = [
        CipherSuite.TlsChaCha20Poly1305Sha256,
        CipherSuite.TlsAes128GcmSha256,
    ];
    let chosen = select_server_suite(&server_suites, &client_suites).unwrap();
    assert(chosen.is_supported());
    assert_eq(chosen.aead_kind().iv_len(), 12);
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    let _g = NamedGroup.X25519;
    print(f"tls13 ok: key={chosen.aead_kind().key_len()}B, tag={chosen.aead_kind().tag_len()}B\n");
}
```

## Alignement sur les spécifications {#specification-alignment}

| Spéc. | Titre | Périmètre |
| --- | --- | --- |
| [RFC 8446](https://datatracker.ietf.org/doc/html/rfc8446) | Transport Layer Security (TLS) Protocol Version 1.3 | Couche d’enregistrement, machines à états de poignée de main, calendrier de clés HKDF, 0-RTT |
| [RFC 8448](https://datatracker.ietf.org/doc/html/rfc8448) | Example Handshake Traces | Alignement des traces au niveau filaire |
| [RFC 8449](https://datatracker.ietf.org/doc/html/rfc8449) | Record Size Limit | Extension `record_size_limit` |
| [RFC 8701](https://datatracker.ietf.org/doc/html/rfc8701) | GREASE | Fonctions auxiliaires de graissage d’extensibilité |
| [RFC 8879](https://datatracker.ietf.org/doc/html/rfc8879) | TLS Certificate Compression | Extension `compress_certificate` et messages de certificat compressés |
| [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) | HKDF | Primitive de dérivation du calendrier de clés |

TLS 1.3 en Verum met l’accent sur deux propriétés structurelles :

1. **Phases de session et de poignée de main typées** — `TlsClient<Phase>` et `TlsServer<Phase>` portent leur phase de cycle de vie (`Handshaking`, `Established`, `Closed`) au niveau des types, et `ClientSm` / `ServerSm` encodent chaque étape de poignée de main RFC 8446 comme une variante d’état explicite.
2. **Calendrier de clés étagé et transcription monotone** — `EarlySecret`, `HandshakeSecret`, `MasterSecret` et `TrafficSecret` sont des types distincts consommant des instantanés de `Transcript`, empêchant tout usage abusif de secrets entre étapes.

## Carte des modules {#module-map}

| Domaine | Module | Types et fonctions clés |
| --- | --- | --- |
| Couche d’enregistrement | `core.net.tls13.record` | `AeadState`, `ContentType`, `TlsPlaintext`, `Tls13RecordError`, `HandshakeReassembler`, `seal_all` |
| Calendrier de clés | `core.net.tls13.keyschedule` | `SecretBytes`, `EarlySecret`, `HandshakeSecret`, `MasterSecret`, `TrafficSecret`, `TrafficKeys` |
| Machines à états de poignée de main | `core.net.tls13.handshake` | `ClientSm`, `ServerSm`, `ClientConfig` (alias de `client_sm.Tls13ClientConfig`), `ServerConfig`, `Transcript`, `HandshakeMessage` |
| Sessions typées | `core.net.tls13.session` | `TlsClient<Phase>`, `TlsServer<Phase>`, `Handshaking`, `Established`, `Closed`, `Progress`, `ServerProgress` |
| Suites de chiffrement | `core.net.tls13.cipher_suite` | `CipherSuite`, `AeadKind`, `HashKind`, `select_server_suite` |
| Groupes nommés | `core.net.tls13.named_group` | `NamedGroup` (`X25519`, `Secp256r1`, `Secp384r1`, `Secp521r1`, `X448`, `Ffdhe2048`…) |
| Schémas de signature | `core.net.tls13.sig_scheme` | `SignatureScheme`, `default_offer_list`, `is_valid_for_certificate_verify` |
| Extensions | `core.net.tls13.handshake.extension` | `Extension`, `ExtensionContext`, SNI, ALPN, KeyShare, EarlyData, PostHandshakeAuthExt, QUIC TP |
| Alertes et erreurs | `core.net.tls13.{alert, error}` | `AlertRecord`, `AlertLevel`, `AlertDescription`, `TlsError` |
| 0-RTT et reprise | `core.net.tls13.handshake.{early_data, psk, resumption, ticket_issuer, resume_verify}` | `EarlyKeys`, `PskIdentity`, `OfferedPsks`, `ClientSession`, `ResumedSession`, `issue_post_handshake_ticket` |
| Anti-rejeu | `core.net.tls13.handshake.zero_rtt_antireplay` | `ReplayCache`, `ReplayConfig`, `ReplayStats`, `ReplayGuard`, `NoReplayGuard` |
| Routage SNI | `core.net.tls13.handshake.sni_resolver` | `ServerNameResolver`, `ServerIdentity`, `ExactMatchResolver`, `SniResolveError` |
| Compression de certificats | `core.net.tls13.cert_compress` | `CertCompressionAlgorithm`, `CompressCertificate`, `CompressedCertificate` |
| GREASE | `core.net.tls13.handshake.grease` | `grease_extension` et fonctions auxiliaires de points de code RFC 8701 |

## Flux de session typé {#typed-session-flow}

Construisez une configuration client avec un `TrustStore` applicatif, une valeur fraîche de 32 octets issue du CSPRNG pour `ClientHello.random`, ainsi que les groupes nommés, suites de chiffrement, schémas de signature et protocoles ALPN proposés :

```verum
mount core.net.tls13.handshake.client_sm.{Tls13ClientConfig};
mount core.net.tls13.cipher_suite.{CipherSuite};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};
mount core.net.tls13.error.{TlsError};
mount core.security.x509.{TrustStore};

fn client_config(
    name: Text,
    trust: TrustStore,
    random: [Byte; 32],
) -> Result<Tls13ClientConfig, TlsError> {
    Tls13ClientConfig.new(
        name,
        trust,
        random,
        [NamedGroup.X25519],
        [CipherSuite.TlsAes128GcmSha256],
        [SignatureScheme.Ed25519Scheme],
        [],
    )
}
```

`TlsClient.new(config)` démarre la poignée de main et renvoie `Result<(TlsClient<Handshaking>, List<Byte>), TlsError>` transportant les octets sortants de poignée de main `ClientHello`. Fournissez chaque message de poignée de main décodé du pair à `progress(self, &inbound) -> Result<Progress, TlsError>` (ce qui consomme le handle courant). Appelez `take_pending()` sur la session renvoyée dans `Progress.Continue` ou `Progress.Done` pour vider en une fois les octets sortants en file d’attente ; le dernier vol client transporte `Finished`, que la couche d’enregistrement protège sous la clé de trafic de poignée de main client avant d’envoyer des données applicatives ([RFC 8446 §4.4](https://www.rfc-editor.org/rfc/rfc8446#section-4.4)).

Une instance établie `TlsClient<Established>` ou `TlsServer<Established>` expose `write(&mut self, data: &[Byte])` et `recv(&mut self, wire: &[Byte])`. `TlsServer<Closed>.connected_summary()` emprunte le résumé de négociation pendant la durée de vie du serveur fermé. L’échange de clés X25519 et la signature/vérification Ed25519 (`core.security.ecc.ed25519`) s’exécutent tous deux en Verum pur sans bibliothèques cryptographiques C externes.

## Calendrier de clés (RFC 8446 §7.1) {#key-schedule-rfc-8446-7-1}

Le calendrier de clés est une chaîne HKDF linéaire dotée de types distincts pour chaque étape afin que la confusion de secrets entre étapes soit rejetée à la compilation :

```text
zero_salt                        PSK (ou zéro)
   │                               │
   └─── HKDF-Extract ──────────────┘
                 │
              EarlySecret
                 │
          ┌──────┼──────────┐
          │      │          │
     c e traffic │     e exp master
                 │
          Derive-Secret("derived")
                 │
              ECDHE(e, s)
                 │
        HKDF-Extract(., .)
                 │
           HandshakeSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c hs traffic │     s hs traffic
                 │
             zero_salt
                 │
        HKDF-Extract(., .)
                 │
            MasterSecret
                 │
          ┌──────┼──────────┐
          │      │          │
    c ap traffic │     exp / res master
            s ap traffic
```

`EarlySecret`, `HandshakeSecret`, `MasterSecret` et `TrafficSecret` vivent dans `core.net.tls13.keyschedule.schedule` et prennent en charge à la fois `HashKind.Sha256` et `HashKind.Sha384`.

## Invariants du protocole {#protocol-invariants}

L’architecture du module garantit ces invariants fondamentaux de la RFC 8446 à travers ses types et codecs :

|Invariant | Appliqué dans |
| --- | --- |
| Le compteur de séquence AEAD par direction croît de façon monotone et échoue de manière sûre (*fail-closed*) au débordement d’`UInt64` | `core.net.tls13.record.aead` (`AeadState`) |
| Le nonce AEAD par enregistrement égale l’IV statique de 12 octets XOR le compteur de séquence grand-boutiste sur 64 bits (§5.3) | `core.net.tls13.record.aead` |
| `SignatureScheme.default_offer_list()` est distinct et non vide ; SHA-1 et RSA PKCS#1 v1.5 sont rejetés pour `CertificateVerify` | `core.net.tls13.sig_scheme` |
| Chaque `CipherSuite` se projette proprement vers sa paire RFC 8446 `(AeadKind, HashKind)` | `core.net.tls13.cipher_suite` |
| `Transcript` s’étend de façon monotone et se réinitialise via un `message_hash` synthétique lors de HelloRetryRequest (§4.4.1) | `core.net.tls13.handshake.transcript` |
| Les sentinelles de rétrogradation (`DOWNGRADE_SENTINEL_TLS12` / `DOWNGRADE_SENTINEL_TLS11`) interrompent les poignées de main rétrogradées (§4.1.3) | `core.net.tls13.version` & `client_sm` |
| `ReplayCache` à filtre de Bloom rotatif à deux compartiments couvre toute la fenêtre de fraîcheur avec chevauchement de grâce (§8.2) | `core.net.tls13.handshake.zero_rtt_antireplay` |
| Vérification MAC en temps constant pour `Finished` et les lieurs PSK | `core.net.tls13.handshake.{client_sm, server_sm, psk}` |

:::note{title="Gestion des tampons secrets"}
`SecretBytes` encapsule `List<Byte>` comme porteur de secret typé ; la mise à zéro automatique à la destruction n’est pas encore émise par le compilateur, de sorte que les appelants ayant des exigences strictes d’effacement mémoire doivent écraser explicitement les tampons sensibles avant de les détruire.
:::

## 0-RTT et reprise de session {#0-rtt-and-session-resumption}

Après réception du `Finished` du client, un serveur peut émettre un ou plusieurs messages `NewSessionTicket` via `core.net.tls13.handshake.ticket_issuer`. Sur un client établi, `recv` expose le dernier événement post-poignée de main via `last_post_handshake()`. Lorsque cela renvoie `Maybe.Some(PostHandshakeOutcome.NewSession(ticket))`, prenez possession du ticket avant de traiter le message post-poignée de main suivant ou d’appeler `close()` (qui effectue la transition vers `TlsClient<Closed>`, où `last_post_handshake()` n’est plus exposé).

`TlsClient.new(config)` démarre toujours une nouvelle poignée de main 1-RTT ; un constructeur public de client repris présentant un ticket enregistré et envoyant des données applicatives précoces n’est pas encore exposé sur `TlsClient`. La vérification PSK côté serveur (`core.net.tls13.handshake.resume_verify.verify_offered_psks`) et l’anti-rejeu 0-RTT (`ReplayCache` à filtres de Bloom rotatifs et suivi de tickets à usage unique) sont disponibles comme composants sans E/S (*sans-I/O*).

## Authentification post-poignée de main et délestage kTLS {#post-handshake-authentication-ktls-offload}

- **Authentification post-poignée de main (RFC 8446 §4.6.2) :** `core.net.tls13.handshake.extension` modélise l’extension filaire `Extension.PostHandshakeAuthExt` (ID 49) et `core.net.tls13.handshake.messages` encode/décode `CertificateRequest` (type 13). La ré-authentification client automatique post-poignée de main n’est pas raccordée dans `TlsClient`/`TlsServer`.
- **Délestage Kernel TLS (kTLS) :** kTLS est exposé sur l’enveloppe de flux [`core.net.tls.TlsStream.enable_ktls(&mut self)`](/fr/docs/stdlib/net#tls-transport) plutôt qu’au sein de `core.net.tls13.record`. Une fois la poignée de main TLS 1.3 achevée sur une socket Linux, `enable_ktls` installe les clés de trafic négociées sur la socket du noyau afin que les lectures et écritures suivantes délestent AEAD vers le noyau tout en conservant la logique de poignée de main, de mise à jour de clés et d’alertes en Verum.

## Pages d’approfondissement {#deep-dive-pages}

- [Machine à états de poignée de main (RFC 8446 §4)](/fr/docs/stdlib/net/tls/handshake) — progression `ClientSm` / `ServerSm`, messages de poignée de main, repliement de transcription, réinitialisation HRR, MAC `Finished`, `CertificateVerify` et vérification de ticket de reprise.
- [Extensions (RFC 8446 §4.2)](/fr/docs/stdlib/net/tls/extensions) — catalogue des extensions avec disposition sur le fil, contextes porteurs, GREASE, PSK, données précoces et paramètres de transport QUIC.
- [Calendrier de clés (RFC 8446 §7)](/fr/docs/stdlib/net/tls/keyschedule) — `HKDF-Expand-Label`, `Derive-Secret`, dérivation précoce/poignée de main/maître, clés de trafic et rotation `KeyUpdate`.
- [Couche d’enregistrement (RFC 8446 §5)](/fr/docs/stdlib/net/tls/record-layer) — `TlsPlaintext`, bourrage du texte en clair interne, scellement/ouverture `AeadState`, construction de nonce et `HandshakeReassembler`.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.net.tls13` (chapeau) | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) |
| `core.net.tls13.alert` | **stable** | [core-tests/net/tls13/alert](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/alert) |
| `core.net.tls13.cipher_suite` | **stable** | [core-tests/net/tls13/cipher_suite](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cipher_suite) |
| `core.net.tls13.named_group` | **stable** | [core-tests/net/tls13/named_group](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/named_group) |
| `core.net.tls13.sig_scheme` | **stable** | [core-tests/net/tls13/sig_scheme](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/sig_scheme) |
| `core.net.tls13.version` | **stable** | [core-tests/net/tls13/version](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/version) |
| `core.net.tls13.cert_compress` | **partial** | [core-tests/net/tls13/cert_compress](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/cert_compress) |
| `core.net.tls13.error` | **partial** | [core-tests/net/tls13/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/error) |
| `core.net.tls13.handshake.{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay}` | **partial** | [core-tests/net/tls13/handshake](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake) |
| `core.net.tls13.handshake.client_sm` | **unverified** | [core-tests/net/tls13/handshake/client_sm](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/handshake/client_sm) |
| `core.net.tls13.keyschedule` & `keyschedule.{derive_secret, hkdf_label, schedule}` | **partial** | [core-tests/net/tls13/keyschedule](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/keyschedule) |
| `core.net.tls13.record.{aead, content_type, fragment, plaintext}` | **partial** | [core-tests/net/tls13/record](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/record) |
| `core.net.tls13.session.state` | **partial** | [core-tests/net/tls13/session/state](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13/session/state) |

## Voir aussi {#see-also}

- [`core.net.tls`](/fr/docs/stdlib/net#tls-transport) — haut niveau `TlsStream`, `TlsConfig`, `TlsConnector`, `TlsAcceptor` et `enable_ktls`.
- [`core.net.quic`](/fr/docs/stdlib/net/quic/) — QUIC transporte `core.net.tls13.handshake` dans des trames `CRYPTO`.
- [`core.net.h3`](/fr/docs/stdlib/net/http3/) — HTTP/3 négocié par ALPN par-dessus QUIC.
- [`core.security`](/fr/docs/stdlib/security/overview) — X.509 `TrustStore.verify`, AEAD, courbes et primitives HKDF.

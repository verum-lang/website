---
sidebar_position: 2
title: Poignée de main TLS 1.3 (RFC 8446 §4)
description: "Machines à états typés client et serveur de la poignée de main, agencements des messages, repliement de la transcription et vérification de tickets de session."
status: partial
status_detail: "core-tests/net/tls13/handshake/{codec, dhe_pool, early_data, extension, grease, messages, psk, resume_verify, resumption, sni_resolver, ticket_issuer, transcript, zero_rtt_antireplay} et la suite chapeau tls13 réussissent sous l’interpréteur ; core-tests/net/tls13/handshake/client_sm reste non vérifié, et la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "3bce0563031a1857"
slug: "/fr/docs/stdlib/net/tls/handshake"
---

# Poignée de main TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` définit les messages, codecs, l'empreinte de
transcription et les machines à états client/serveur d'une poignée de main
TLS 1.3. Le client consomme chaque message de poignée de main décodé via
`ClientSm.on_handshake` et renvoie l'état suivant accompagné d'un `StepOutput`
(ou d'une `TlsError`).

## Démarrage rapide {#quick-start}

Construisez et validez une entrée d'identité de clé pré-partagée (PSK) TLS 1.3 pour la reprise de session :

```verum
mount core.net.tls13.handshake.psk.{PskIdentity};

fn main() {
    let id = PskIdentity.new(b"ticket-v1".to_list(), 120_u32).unwrap();
    let _p = id;
    print("tls13 handshake psk ok\n");
}
```

## Machine à états typés {#typed-state-machine}

Chaque branche de `ClientSm` détient l'état exact requis pour le prochain
message de poignée de main licite :

```verum
// Chaque branche porte un suffixe `Sm` afin que les variantes du type somme
// n'entrent pas en collision avec les types d'enregistrements d'état sous-jacents.
public type ClientSm is
      StartSm { config: Tls13ClientConfig }
    | WaitServerHelloSm(WaitServerHello)
    | WaitEncryptedExtensionsSm(WaitEncryptedExtensions)
    | WaitCertOrCrSm(WaitCertOrCr)
    | WaitCertSm(WaitCert)
    | WaitCertVerifySm(WaitCertVerify)
    | WaitFinishedSm(WaitFinished)
    | ConnectedSm(Connected)
    | ClosedSm;
```

- `ClientSm.start()` obtient des paires de clés éphémères depuis `LocalDhePool`.
  Les applications fournissant une génération de clés personnalisée passent un
  `&mut dyn DhePool` à `start_with_key_pool`. `DheKeyPair.from_x25519_secret`
  dérive la moitié publique à partir d'une clé privée fraîche fournie par
  l'appelant.
- `ServerConfig.new` accepte une chaîne de certificats DER avec la feuille en
  tête, un `Heap<dyn CertSigner>`, un `Heap<dyn DhePool>`, les valeurs
  `NamedGroup` acceptées, les préférences ALPN et les valeurs `CipherSuite`.
  Chaque poignée de main tire un nouveau `ServerHello.random` et demande sa
  propre paire de clés éphémère au pool configuré.
- `ServerSm` consomme un `ClientHello`, émet le vol serveur (`ServerHello`,
  `EncryptedExtensions`, `Certificate`, `CertificateVerify`, `Finished`) et
  vérifie le `Finished` du client avant de passer à une session connectée.

:::note{title="Note sur l'interpréteur pour les descripteurs CertSigner dynamiques"}
L'interpréteur signale actuellement une erreur lors de la libération du dernier
descripteur possédé vers un `CertSigner` implémenté dynamiquement.
:::

## Table des messages de poignée de main {#handshake-message-table}

| Code type | Message | Module | Section RFC 8446 |
| :---: | --- | --- | --- |
| `1` | `ClientHello` | `handshake.messages` | §4.1.2 |
| `2` | `ServerHello` / `HelloRetryRequest` | `handshake.messages` | §4.1.3 |
| `4` | `NewSessionTicket` | `handshake.messages` | §4.6.1 |
| `5` | `EndOfEarlyData` | `handshake.messages` | §4.5 |
| `8` | `EncryptedExtensions` | `handshake.messages` | §4.3.1 |
| `11` | `Certificate` | `handshake.messages` | §4.4.2 |
| `13` | `CertificateRequest` | `handshake.messages` | §4.3.2 |
| `15` | `CertificateVerify` | `handshake.messages` | §4.4.3 |
| `20` | `Finished` | `handshake.messages` | §4.4.4 |
| `24` | `KeyUpdate` | `handshake.messages` | §4.6.3 |
| `254` | `message_hash` (condensat HRR synthétique) | `handshake.transcript` | §4.4.1 |

Chaque message de poignée de main utilise l'enveloppe commune sur 4 octets :

```text
[msg_type u8] [length u24] [body ...]
```

Les utilitaires préfixés par la longueur (`vec_u8`, `vec_u16`, `vec_u24` dans
`handshake.codec`) réservent l'espace du préfixe dans le tampon de sortie et
renseignent la longueur une fois la fermeture d'écriture synchrone retournée ; un
corps dépassant la largeur du préfixe renvoie `CodecError.Overflow`, et un
écrivain défaillant laisse les octets déjà écrits dans le tampon.

### Offres PSK et résolution SNI {#psk-offers-and-sni-resolution}

- **Offres PSK (`handshake.psk`)** : construisez chaque identité via
  `PskIdentity.new(identity, age)` (1–65 535 octets) et assemblez les offres
  avec `OfferedPsks.new(identities, binders)`. `encode_binders` émet des
  longueurs sur 1 octet pour chaque lieur (*binder*) de 32 à 255 octets. Les
  offres vides, les lieurs plus courts que 32 octets ou les comptes discordants
  échouent avec `CodecError.InvalidValue`.
- **Résolution SNI (`handshake.sni_resolver`)** : configurez
  `ExactMatchResolver` avec `with_exact(host, identity)`,
  `with_wildcard(pattern, identity)` (le motif doit commencer par `*.`) et
  `with_default(identity)`, en associant des chaînes feuille en tête à un
  signataire via `ServerIdentity.new(chain, signer)`. Les noms d'hôtes exacts
  priment sur les jokers à une seule étiquette, qui priment sur la valeur par
  défaut ; les noms sans correspondance ou absents produisent
  `SniResolveError.NoMatch` ou `SniResolveError.NoSniProvided`.

## `ClientHello` {#clienthello}

```text
uint16 legacy_version = 0x0303;        // compatibilité middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Exigences de compatibilité middlebox renseignées par `ClientSm` et validées sur `ServerHello` (`encode_client_hello` écrit les champs tels que fournis) :

- `legacy_version` vaut toujours `0x0303` ; TLS 1.3 (`0x0304`) est négocié dans
  l'extension `supported_versions`.
- `legacy_compression_methods` vaut toujours `[0x00]`.
- `legacy_session_id` est renvoyé en écho par le serveur dans
  `legacy_session_id_echo`.

## `ServerHello`, `HelloRetryRequest` et sentinelles de rétrogradation {#serverhello-helloretryrequest-and-downgrade-sentinels}

`ServerHello` et `HelloRetryRequest` partagent la même disposition sur le fil.
Un serveur signale une nouvelle tentative en fixant `ServerHello.random` au
condensat SHA-256 fixe de 32 octets de `"HelloRetryRequest"` (RFC 8446 §4.1.3) :

```text
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Utilisez `is_hello_retry_request(&server_hello)` pour distinguer un HRR d'un
`ServerHello` normal.

Selon la RFC 8446 §4.1.3, un serveur compatible TLS 1.3 négociant TLS 1.2 ou 1.1
place une sentinelle de 8 octets à la fin de `ServerHello.random` :

```text
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

`ClientSm` détecte l'une ou l'autre sentinelle et interrompt avec
`TlsError.ProtocolVersion`.

## Empreinte de transcription (§4.4.1) {#transcript-hash-4-4-1}

`Transcript` accumule chaque octet de message de poignée de main à partir de
`ClientHello1`. `Transcript.snapshot()` renvoie une `List<Byte>` possédée de
32 octets pour `HashKind.Sha256` ou de 48 octets pour `HashKind.Sha384` sans
muter le hacheur en cours. Sur `HelloRetryRequest`,
`Transcript.reseed_for_hrr()` remplace le hacheur en cours par une nouvelle
instance ensemencée avec le cadrage synthétique `message_hash` :

```text
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

## MAC `Finished` (§4.4.4) {#finished-mac-4-4-4}

```text
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` est le secret de trafic de poignée de main de l'émetteur
(`client_handshake_traffic_secret` ou `server_handshake_traffic_secret`). Les
deux machines à états vérifient la longueur exacte du condensat et comparent
`verify_data` en temps constant. Après vérification du `Finished` du client,
`ServerSm` partage la session négociée avec sa sortie d'achèvement afin que les
secrets de trafic applicatif restent disponibles après la libération de la
machine à états.

## `Certificate` et `CertificateVerify` (§4.4.2–§4.4.3) {#certificate-and-certificateverify-4-4-2-4-4-3}

Après le traitement d'un message `Certificate` du serveur,
`WaitCertVerify.received_certificate()` emprunte le certificat feuille analysé
et `received_chain_der()` emprunte les entrées DER brutes dans l'ordre du fil.
L'authentification du pair n'est achevée qu'une fois que `CertificateVerify`, la
validation de la chaîne de confiance/du nom d'hôte et `Finished` ont réussi ;
`StepOutput.is_connected()` indique quand la poignée de main est terminée.

Pour encoder une chaîne serveur, passez les entrées DER avec la feuille en tête
à `CertificateMessage.server_chain`, qui émet un contexte de requête vide et
des extensions vides par entrée.

`CertificateVerify` signe :

```text
64 * 0x20 (espace ASCII)
|| context_string
|| 0x00
|| Transcript-Hash(jusqu'à et y compris Certificate)
```

Les chaînes de contexte sont `"TLS 1.3, server CertificateVerify"` (du serveur
vers le client) et `"TLS 1.3, client CertificateVerify"` (du client vers le
serveur). Selon la RFC 8446 §4.4.3, SHA-1 et RSA PKCS#1 v1.5 sont interdits
dans `CertificateVerify` ;
`SignatureScheme.is_valid_for_certificate_verify()` applique cette règle.

## Vol complet à 1-RTT {#full-1-rtt-flight}

```text
-> ClientHello
     supported_versions, supported_groups, signature_algorithms,
     key_share, server_name, alpn, [extensions grease]

<- ServerHello (supported_versions = TLS 1.3, key_share)
<- EncryptedExtensions (server_name, alpn, ...)
<- Certificate
<- CertificateVerify
<- Finished

-> [ChangeCipherSpec optionnel pour compatibilité middlebox]
-> Finished
-> (données applicatives)

<- NewSessionTicket * N
```

## Messages post-poignée de main et reprise par ticket {#post-handshake-messages-and-ticket-resumption}

- **`KeyUpdate` (§4.6.3)** : effectue la rotation des clés de trafic applicatif
  via `HKDF-Expand-Label(current, "traffic upd", "", Hash.len)`.
- **`NewSessionTicket` (§4.6.1)** :
  `core.net.tls13.handshake.ticket_issuer.{issue_post_handshake_ticket, issue_post_handshake_tickets}`
  prennent un horodatage Unix non signé (en secondes) comme dernier argument,
  authentifient la durée de vie, le masque d'âge, l'heure d'émission et la
  limite de données précoces (*early-data*) à l'intérieur du ticket chiffré à
  l'aide d'une entropie OS fraîche (échouant de manière sécurisée si l'entropie
  échoue), et rejettent `lifetime_seconds > 604_800` (7 jours) avec
  `IssueError.Ticket(TicketError.MalformedTicket)` (une durée de vie `0`
  désactive la reprise).
- **État de reprise côté client (`handshake.resumption`)** :
  `client_session_from_nst` construit une `ClientSession` enregistrant l'heure
  de réception monotone locale ; `offer_identity(now)` calcule l'identité
  opaque et l'âge obfusqué du ticket.
- **Vérification PSK côté serveur (`handshake.resume_verify`)** :
  `verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` renvoie
  `Result<ResumedSession, ResumeVerifyError>`, exposant `selected_identity()`
  (indice basé à 0) et `early_data_limit()`. Un écart d'âge au-delà de
  10 secondes autorise la reprise en 1-RTT avec une limite de données précoces
  nulle ; seul l'indice d'identité `0` peut recevoir des données précoces, et
  les serveurs doivent toujours appliquer la protection contre le rejeu
  (`core.net.tls13.handshake.zero_rtt_antireplay`). Les discordances de lieurs
  échouent avec `ResumeVerifyError.BinderMismatch`, et les tickets expirés,
  datés dans le futur ou hérités non authentifiés sont ignorés.

## Voir aussi {#see-also}

- [Vue d'ensemble de `core.net.tls13`](/fr/docs/stdlib/net/tls/) — carte des modules et tableau de conformité.
- [Extensions (RFC 8446 §4.2)](/fr/docs/stdlib/net/tls/extensions) — contextes porteurs et formats sur le fil.
- [Calendrier de clés (RFC 8446 §7)](/fr/docs/stdlib/net/tls/keyschedule) — chaîne de dérivation des secrets.
- [Couche d'enregistrement (RFC 8446 §5)](/fr/docs/stdlib/net/tls/record-layer) — cadrage AEAD et `HandshakeReassembler`.

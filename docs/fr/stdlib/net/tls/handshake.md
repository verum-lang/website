---
sidebar_position: 2
title: Poignée de main TLS 1.3 (RFC 8446 §4)
description: Machines à états typés client et serveur de la poignée de main, agencements des messages et repliement de la transcription.
locale: "fr"
canonicalId: "stdlib/net/tls/handshake"
canonicalSha256: "45023dd84ece1c4c"
slug: "/fr/docs/stdlib/net/tls/handshake"
---

# Poignée de main TLS 1.3 — RFC 8446 §4 {#tls-1-3-handshake-rfc-8446-4}

`core.net.tls13.handshake` définit les messages et les états d'une poignée de
main TLS 1.3. Le client consomme chaque message de poignée de main décodé via
`ClientSm.on_handshake` et renvoie l'état suivant ou une erreur TLS.

## Machine à états typés {#typed-state-machine}

L'état du client transporte les données nécessaires pour le message suivant.

```verum
// Chaque branche porte un suffixe `Sm` — les noms nus sont les
// types d'enregistrements d'état, et les branches du type somme ne doivent pas entrer en collision avec eux.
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

`ClientSm.start()` obtient des paires de clés éphémères depuis `LocalDhePool`.
Une application disposant de sa propre source de clés éphémères peut passer
un `DhePool` à `start_with_key_pool`. `DheKeyPair.from_x25519_secret` dérive la
moitié publique à partir d'une clé privée fraîche fournie par l'appelant. Le
client envoie chaque part publique et conserve la moitié privée correspondante
pour ServerHello. Avec X25519 sélectionné, le client QUIC peut émettre un vol
Initial contenant le ClientHello TLS, son aléa de 32 octets et une part
publique X25519 de 32 octets. Ce chemin s'exécute dans l'interpréteur à
partir du code source et du bytecode sérialisé.

`ServerConfig.new` prend une chaîne de certificats DER commençant par la
feuille, un `Heap<dyn CertSigner>`, un `Heap<dyn DhePool>`, les groupes acceptés, les préférences
ALPN et les suites cryptographiques. Chaque poignée de main serveur tire un
nouvel aléa `ServerHello.random`. Les connexions utilisant une politique
partagée utilisent le même signataire et demandent au pool configuré leur
propre paire de clés éphémères. Le verrou sur le pool ne couvre que cette
requête.

`ServerSm` attend un ClientHello, produit son vol de réponse et vérifie le
Finished du client avant de signaler une session connectée.

## Tableau des messages de la poignée de main {#handshake-message-table}

| Code de type | Message | Module | KAT |
|:---------:|---------|--------|-----|
| 1 | `ClientHello` | `handshake.messages` | [`client_hello_encode`](#references) |
| 2 | `ServerHello` + HRR | même module | [`server_hello_encode`](#references), [`hrr_random_sentinel`](#references) |
| 4 | `NewSessionTicket` | même module | [`new_session_ticket_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 5 | `EndOfEarlyData` | même module | [`handshake_roundtrip`](#references) |
| 8 | `EncryptedExtensions` | même module | [`encrypted_extensions_encode`](#references) |
| 11 | `Certificate` | même module | [`certificate_encode_kat`](#references) |
| 13 | `CertificateRequest` | même module | [`certificate_request_encode`](#references) |
| 15 | `CertificateVerify` | même module | [`certificate_encode_kat`](#references) |
| 20 | `Finished` | même module | [`finished_encode_kat`](#references), [`finished_mac`](#references) |
| 24 | `KeyUpdate` | même module | [`handshake_roundtrip`](#references) |
| 254 | `message_hash` (synthétique, §4.4.1) | même module | [`derive_secret_label_bytes`](#references) |

Chaque message s'encode avec une enveloppe commune de 4 octets :

```
[msg_type u8] [length u24] [body ...]
```

L'aller-retour encodage → décodage est exercé dans
[`handshake_roundtrip`](#references) pour les 10 variantes émises.

L'encodeur réserve la longueur dans la sortie et la remplit une fois que le
corps a réussi. Un écrivain en échec conserve les octets qu'il a déjà ajoutés.
Un corps trop grand pour son préfixe renvoie `CodecError.Overflow`. Les
fonctions publiques `vec_u8`, `vec_u16` et `vec_u24` exigent un écrivain
synchrone.

Pour une offre PSK, construisez chaque identité avec
`PskIdentity.new(identity, age)`, puis passez les identités et leurs lieurs
correspondants à `OfferedPsks.new`. Les deux constructeurs renvoient
`Result<..., CodecError>`. Une identité contient de 1 à 65 535 octets. `encode_binders` écrit
un octet de longueur pour chaque lieur de 32 à 255 octets. Une offre vide, un lieur
de moins de 32 octets ou un nombre différent d'identités et de lieurs est rejeté avec
`CodecError.InvalidValue`.

Configurez `ExactMatchResolver` depuis `core.net.tls13.handshake.sni_resolver`
avec `with_exact(host, identity)`, `with_wildcard(pattern, identity)` et
`with_default(identity)`. Chaque méthode renvoie le résolveur configuré ; un motif
joker doit commencer par `*.`, sinon `with_wildcard` laisse le résolveur inchangé.
`ServerIdentity.new(chain, signer)` maintient ensemble la chaîne de certificats
commençant par la feuille et le moteur de signature. Un hôte exact prévaut sur
un joker, qui correspond à une étiquette non vide. La valeur par défaut couvre
les noms non correspondants ou absents. Un résolveur sans entrée correspondante
ni valeur par défaut renvoie `SniResolveError.NoMatch` ou `SniResolveError.NoSniProvided`.

L'interpréteur signale actuellement une erreur lorsqu'il libère le dernier
descripteur détenu vers un `CertSigner` implémenté dynamiquement.

## ClientHello {#clienthello}

```
uint16 legacy_version = 0x0303;        ← compatibilité middlebox (TLS 1.2)
opaque random[32];
opaque legacy_session_id<0..32>;
CipherSuite cipher_suites<2..2^16-2>;
opaque legacy_compression_methods<1..2^8-1> = { 0 };
Extension extensions<8..2^16-1>;
```

Pièges de traversée des middleboxes intégrés dans l'encodeur :

- `legacy_version` vaut toujours `0x0303` ; la véritable version figure dans
  l'extension `supported_versions`.
- `legacy_compression_methods` vaut toujours `[0x00]`.
- `legacy_session_id` est renvoyé en écho par le serveur dans son
  `legacy_session_id_echo` ; une valeur de 32 octets est typique.

## ServerHello et HelloRetryRequest {#serverhello-and-helloretryrequest}

ServerHello et HRR partagent la même forme sur le fil. Le serveur signale
« nouvelle tentative demandée » en fixant le champ `random` à l'empreinte
SHA-256 fixe sur 32 octets de `"HelloRetryRequest"` (RFC 8446 §4.1.3) :

```
HRR_RANDOM = CF 21 AD 74 E5 9A 61 11 BE 1D 8C 02 1E 65 B8 91
             C2 A2 11 16 7A BB 8C 5E 07 9E 09 E2 C8 A8 33 9C
```

Détection côté client : comparer octet par octet l'aléa reçu à
`HRR_RANDOM`. Les serveurs DOIVENT émettre cette valeur exacte ; voir
[`hrr_random_sentinel`](#references).

## Sentinelle de rétrogradation (§4.1.3) {#downgrade-sentinel-4-1-3}

Un serveur compatible TLS 1.3 contraint de négocier 1.2 doit fixer les 8
derniers octets de `ServerHello.random` à une sentinelle :

```
DOWNGRADE_SENTINEL_TLS12 = "DOWNGRD\x01"
DOWNGRADE_SENTINEL_TLS11 = "DOWNGRD\x00"
```

Un client compatible 1.3 détecte l'une ou l'autre sentinelle dans un ServerHello
1.2 et interrompt la connexion avec `TlsError.ProtocolVersion`. Voir
[`version_codepoints`](#references).

## Empreinte de transcription (§4.4.1) {#transcript-hash-4-4-1}

Une unique empreinte courante accumule chaque octet de message de poignée de
main depuis `ClientHello1` jusqu'au point courant. `Transcript.snapshot()`
renvoie une `List<Byte>` détenue de 32 octets pour SHA-256 ou de 48 octets pour
SHA-384. Le `HashKind` de la suite cryptographique implémente `Clone`. Cloner
le sélecteur préserve l'algorithme pour son utilisation dans la transcription
et le calendrier de clés. Les appelants peuvent conserver ou modifier un
instantané pendant que la transcription accepte d'autres messages.
HelloRetryRequest réinitialise la transcription avec un enregistrement
synthétique `message_hash`.

```
new transcript := type(254) || length(hash_len) || Hash(ClientHello1)
```

`Transcript.reseed_for_hrr()` remplace le hacheur actif par un nouveau et
alimente le préfixe de 4 octets + `Hash(CH1)`. Voir
[`transcript_surface`](#references).

## MAC Finished (§4.4.4) {#finished-mac-4-4-4}

```
finished_key = HKDF-Expand-Label(base_key, "finished", "", Hash.len)
verify_data  = HMAC-Hash(finished_key, Transcript-Hash(everything so far))
```

`base_key` est le secret de trafic de l'*émetteur* à l'étape courante
(`client_handshake_traffic_secret` pour le Finished du client,
`server_handshake_traffic_secret` pour celui du serveur). Le corps du message
de poignée de main Finished est exactement `verify_data`, sans autre cadrage
que l'enveloppe standard de poignée de main de 4 octets.

Les deux machines à états de poignée de main vérifient que le MAC possède la
longueur de hachage négociée et comparent ses octets en temps constant. Après
un Finished client valide, la machine à états serveur et sa sortie d'achèvement
partagent la session négociée. La sortie conserve les secrets de trafic
applicatif client et serveur après la libération de la machine à états.

Voir [`finished_mac`](#references) et [`finished_encode_kat`](#references).

## CertificateVerify (§4.4.3) {#certificateverify-4-4-3}

Après un message Certificate du serveur, `WaitCertVerify.received_certificate()`
emprunte la feuille analysée et `received_chain_der()` emprunte les entrées
DER d'origine dans l'ordre sur le fil. À ce stade, le pair a présenté ces
octets. L'authentification du pair exige toujours CertificateVerify, les
vérifications de chaîne de confiance et de nom d'hôte, ainsi que la vérification
Finished. `StepOutput.is_connected()` indique si une étape a produit une
connexion établie.

Pour encoder un message Certificate serveur, passez les entrées DER dans leur
ordre prévu à `CertificateMessage.server_chain`. L'encodeur émet un contexte
de requête vide et des listes d'extensions vides par entrée.

La signature est calculée sur :

```
64 × 0x20 (rembourrage d'espaces)
|| context_string
|| 0x00
|| Transcript-Hash(jusqu'à Certificate inclus)
```

Chaînes de contexte :

- `"TLS 1.3, server CertificateVerify"` (serveur → client)
- `"TLS 1.3, client CertificateVerify"` (client → serveur, mTLS)

Le message `CertificateVerify` transporte :

```
SignatureScheme algorithm (u16) || opaque signature<0..2^16-1>
```

La RFC 8446 §4.4.3 interdit SHA-1 et PKCS#1 v1.5 pour CertificateVerify ;
seuls les schémas RSA-PSS, ECDSA-SHA2 et Ed25519/Ed448 sont admissibles.
`SignatureScheme.is_valid_for_certificate_verify()` l'impose.

## Aller-retour ClientHello → Finished {#clienthello-finished-round-trip}

Vol complet en 1-RTT (sans HRR, sans reprise) :

```
→ ClientHello
  supported_versions, supported_groups, signature_algorithms,
  key_share, server_name, application_layer_protocol_negotiation,
  [extensions GREASE]

← ServerHello
    supported_versions (= TLS 1.3), key_share
← EncryptedExtensions
    server_name, ALPN, [autres]
← Certificate
← CertificateVerify
← Finished

→ [ChangeCipherSpec factice optionnel pour middlebox]
→ Finished
→ (données applicatives)

← NewSessionTicket × N   (le serveur peut les différer)
```

L'annexe A de la RFC 8448 fixe la transcription exacte à l'octet pour ce
flux — voir [`rfc8448_simple_1rtt`](#references). L'annexe B couvre la
variante reprise / 0-RTT ; l'annexe C la variante HRR.

## Post-poignée de main {#post-handshake}

- **KeyUpdate (§4.6.3) :** demande une rotation des clés ; le pair DEVRAIT
  répondre avec son propre KeyUpdate. Les deux parties dérivent les secrets de
  trafic de génération suivante via
  `HKDF-Expand-Label(current, "traffic upd", "", len)`.
  Le théorème V2 décharge l'obligation de monotonie (voir
  [`v2_key_update_theorem`](#references)).
- **NewSessionTicket (§4.6.1) :** le serveur émet un matériau de reprise lié au
  secret maître ; peut porter l'extension `early_data` annonçant
  `max_early_data_size` pour le 0-RTT.
- **CertificateRequest (§4.6.2) :** authentification mutuelle post-poignée de
  main — l'extension `post_handshake_auth` du client active l'option dès le
  ClientHello.

Les fonctions `issue_post_handshake_ticket` et `issue_post_handshake_tickets` de
`core.net.tls13.handshake.ticket_issuer` prennent un horodatage Unix non signé
en secondes comme dernier argument. Le serveur stocke cet horodatage à
l'intérieur du ticket chiffré. Chaque ticket utilise un aléa frais du système
d'exploitation pour son masqueur d'âge et son nonce. En cas d'échec d'entropie
du système d'exploitation, l'émission s'arrête avant qu'un ticket puisse être
renvoyé. Le client enregistre son instant de réception local avec un `Instant`
monotone lorsqu'il crée une session.

`client_session_from_nst` crée une session client à partir du
`NewSessionTicket` reçu. Appelez `offer_identity(now)` sur cette session pour
produire son identité opaque et son âge masqué courant. L'émetteur authentifie
la durée de vie, le masque d'âge, l'heure d'émission et la limite de données
précoces dans le ticket chiffré. La durée de vie maximale est de sept jours. Une
durée de vie nulle désactive la reprise.

`verify_offered_psks(key, offer, suite, truncated_hash, now_unix)` renvoie
`Result<ResumedSession, ResumeVerifyError>`, où `selected_identity()` donne
l'indice d'identité sélectionné (indexé à partir de 0) et `early_data_limit()`
donne la limite d'octets de données précoces. Une différence d'âge supérieure à
dix secondes autorise une reprise 1-RTT avec une limite de données précoces
nulle. Seule la première identité proposée peut recevoir des données précoces.
Le serveur a toujours besoin de la protection anti-rejeu de son déploiement
avant d'accepter le 0-RTT. Un lieur discordant sur un ticket sélectionné fait
échouer la poignée de main avec `ResumeVerifyError.BinderMismatch`. Le
vérificateur ignore les tickets expirés, les heures d'émission futures et les
anciens formats de ticket ne portant aucune durée de vie authentifiée.

## Références {#references}

- `vcs/specs/L2-standard/net/tls13/client_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/server_hello_encode.vr`
- `vcs/specs/L2-standard/net/tls13/hrr_random_sentinel.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_type_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/handshake_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/finished_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/finished_mac.vr`
- `vcs/specs/L2-standard/net/tls13/new_session_ticket_encode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/transcript_surface.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/derive_secret_label_bytes.vr`
- `vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_simple_1rtt.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_resumed_appendix_b.vr`
- `vcs/specs/L2-standard/net/kat/rfc8448_hrr_appendix_c.vr`

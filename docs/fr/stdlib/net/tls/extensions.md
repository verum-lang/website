---
sidebar_position: 3
title: Extensions TLS 1.3 (RFC 8446 §4.2)
description: Catalogue complet des extensions avec format sur le fil, règles de porteur et vecteurs KAT exacts à l'octet.
locale: "fr"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b62e1da2cb13bf22"
slug: "/fr/docs/stdlib/net/tls/extensions"
---

# Extensions TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expose un unique type somme `Extension`
couvrant chaque extension prise en charge par warp. Le décodeur est sensible
au contexte : `decode_extensions_block(reader, ctx)` répartit selon le message
porteur (`ClientHelloCtx` / `ServerHelloCtx` / `HelloRetryRequestCtx` /
`EncryptedExtensionsCtx` / `CertificateCtx` / `CertificateRequestCtx` /
`NewSessionTicketCtx`) afin que `supported_versions` se développe correctement
en `SupportedVersionsClient` ou `SupportedVersionsServer`.

Chaque extension encapsule son corps avec un préfixe de longueur `u16` :

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Catalogue des extensions {#extension-catalogue}

| ID | Nom | Porteurs | KAT |
|---:|-----|----------|-----|
| 0 | `server_name` | CH, EE | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | indirect via [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | — (CT v1.1) |
| 28 | `record_size_limit` | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |
| 27 | `compress_certificate` (RFC 8879) | CH | [`cert_compress_rfc8879`](#references) |
| 41 | `pre_shared_key` | CH (dernier), SH | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | [`quic_tp_record_size_ext_kat`](#references) |

`core.net.tls13.handshake.grease.grease_extension(entropy)` sélectionne l'un
des 16 identifiants GREASE à l'aide des quatre bits de poids faible de son
entrée `UInt64`. Par exemple, l'entrée `2` s'encode en `2a 2a 00 00`, soit un
identifiant suivi d'un corps de longueur nulle. Le décodeur d'extensions
préserve l'identifiant et le corps d'une extension inconnue lors du
réencodage. Un corps tronqué renvoie `CodecError.Truncated`.

## Partage de clé (§4.2.8) — trois porteurs {#key-share-4-2-8-three-carriers}

L'extension KeyShare possède trois formes structurellement distinctes sur le
fil selon le message porteur :

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← répété pour chaque groupe proposé

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← unique part sélectionnée

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← aucun matériau de clé
```

ADT :

```verum
public type Extension is
    // ...
    | KeyShareClient { shares: List<KeyShareEntry> }
    | KeyShareServer { share:  KeyShareEntry }
    | KeyShareHelloRetryRequest { selected_group: NamedGroup }
    // ...
```

Groupes nommés pris en charge (RFC 8446 §4.2.7) : X25519 (0x001D, obligatoire),
Secp256r1 (0x0017, obligatoire pour WebPKI), Secp384r1, Secp521r1, X448,
ffdhe2048/3072/4096. Voir
[`named_group_codepoints`](#references).

## Algorithmes de signature vs signature_algorithms_cert (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Deux extensions ayant un *format sur le fil identique* mais des identifiants différents :

- `signature_algorithms` (13) — liste acceptée par le pair pour la signature
  `CertificateVerify` de l'autre partie.
- `signature_algorithms_cert` (50) — liste acceptée par le pair pour les
  signatures figurant sur la *chaîne de certificats* elle-même. Si absente,
  la liste de l'autre extension s'applique.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

Points de code `SignatureScheme` (§4.2.3 / §4.4.3) : `rsa_pkcs1_sha256`,
`ecdsa_secp256r1_sha256`, `rsa_pss_rsae_sha256`, `ed25519`, etc. Un schéma
est licite pour `CertificateVerify` ssi il est post-TLS 1.2 (pas de SHA-1,
pas de PKCS#1 v1.5) ; `SignatureScheme.is_valid_for_certificate_verify()`
l'impose.

## Versions prises en charge (§4.2.1) — deux porteurs {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 correspond à `0x0304` ; la version historique dans le champ externe
`ClientHello.legacy_version` est toujours `0x0303` (sentinelle TLS 1.2). La
*véritable* version se trouve dans cette extension. Les sentinelles de
rétrogradation (§4.1.3) complètent la logique : un client compatible 1.3 qui
reçoit TLS 1.2 doit vérifier la présence de `DOWNGRD\x01` dans les 8 derniers
octets de `ServerHello.random` et interrompre la connexion s'il est présent.

## Clé pré-partagée (§4.2.11) {#pre-shared-key-4-2-11}

Le porteur de reprise de session : identifie les PSK proposées par le client
ainsi que les lieurs HMAC prouvant leur possession :

```
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   ← un par identité, sortie HMAC-Hash
    }
}
```

Calcul du lieur (§4.2.11.2) :

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` = tout jusqu'au bloc des lieurs inclus, à l'exclusion de
celui-ci. `ResumptionBinder` pour les tickets issus de `NewSessionTicket` ;
`ExternalBinder` pour les PSK hors bande.

`obfuscated_ticket_age = (elapsed_ms + ticket_age_add) mod 2^32`
masque l'âge horloge réel aux observateurs passifs.

Voir [`psk_extension_encode_kat`](#references),
[`binder_flavor_label`](#references).

## Données précoces (§4.2.10) — trois formes {#early-data-4-2-10-three-forms}

Même identifiant d'extension (42), trois formes selon le porteur :

- **ClientHello + EncryptedExtensions :** corps vide (0 octet).
- **NewSessionTicket :** `max_early_data_size` sur 4 octets (`u32` grand-boutiste)
  — annonce le budget 0-RTT pour la prochaine reprise.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Voir [`nst_early_data_ext_kat`](#references),
[`early_data_budget`](#references).

## Paramètres de transport QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

L'extension ID 57 encapsule une chaîne d'octets opaque transportant le format
fil `transport_params` QUIC émis par `core.net.quic.transport_params.encode` :

```
[0x00 0x39] [outer_len u16] [body bytes]
```

La couche TLS n'analyse pas le corps ; QUIC s'en charge une fois la poignée de
main terminée. Voir [`quic_tp_record_size_ext_kat`](#references).

## Limite de taille d'enregistrement (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Annonce la taille maximale de texte en clair d'enregistrement que l'expéditeur
accepte de recevoir. Le plafond du texte en clair interne TLS 1.3 est 16384
(2¹⁴) ; `limit` DOIT être ≥ 64 pour éviter toute fragilité liée à la taille
des alertes. Voir [`quic_tp_record_size_ext_kat`](#references).

## Transmission des extensions inconnues {#unknown-extension-passthrough}

```verum
Extension.Unknown { ext_type: UInt16, data: List<Byte> }
```

Préserve tout type d'extension que warp ne décode pas structurellement.
Nécessaire pour GREASE et pour la compatibilité ascendante lorsqu'un pair
annonce une extension que la plateforme ne comprend pas encore.

## Références {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
- `vcs/specs/L2-standard/net/tls13/signature_algorithms_cert_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/key_share_extension_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_cookie_status_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/psk_ke_mode.vr`
- `vcs/specs/L2-standard/net/tls13/nst_early_data_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/early_data_budget.vr`
- `vcs/specs/L2-standard/net/tls13/post_handshake_auth_typecheck.vr`
- `vcs/specs/L2-standard/net/tls13/quic_tp_record_size_ext_kat.vr`
- `vcs/specs/L2-standard/net/tls13/cert_compress_rfc8879.vr`
- `vcs/specs/L2-standard/net/tls13/grease_rfc8701.vr`
- `vcs/specs/L2-standard/net/tls13/named_group_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/signature_scheme_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/binder_flavor_label.vr`
- `vcs/specs/L2-standard/net/tls13/version_codepoints.vr`

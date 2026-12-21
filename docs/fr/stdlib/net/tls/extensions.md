---
sidebar_position: 3
title: Extensions TLS 1.3 (RFC 8446 §4.2)
description: Catalogue complet des extensions avec format sur le fil, règles de porteur et vecteurs KAT exacts à l'octet.
locale: "fr"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "3a5ee1cf8e982cb6"
slug: "/fr/docs/stdlib/net/tls/extensions"
---

# Extensions TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expose le type somme `Extension` et le
codec sensible au contexte utilisé par la couche de négociation TLS 1.3.
`decode_extensions_block(reader, ctx)` aiguille selon le contexte porteur
`ExtensionContext` (`ClientHelloCtx` / `ServerHelloCtx` /
`HelloRetryRequestCtx` / `EncryptedExtensionsCtx` / `CertificateCtx` /
`CertificateRequestCtx` / `NewSessionTicketCtx`), afin que les extensions
dépendantes du contexte (`supported_versions`, `key_share` et `early_data`)
soient décodées vers la variante exacte du porteur.

Chaque extension encadre son corps par un préfixe de longueur `u16` :

```
[ExtensionType u16] [outer_len u16] [body ...]
```

## Catalogue des extensions {#extension-catalogue}

| ID | Nom | Porteurs | Codec | KAT |
|---:|------|----------|-------|-----|
| 0 | `server_name` | CH, EE | `Extension.ServerNameExt` | [`sni_encode_kat`](#references) |
| 5 | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` | [`psk_cookie_status_ext_kat`](#references) |
| 10 | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` | [`supported_groups_versions_kat`](#references) |
| 13 | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` | indirect via [`certificate_request_encode`](#references) |
| 16 | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` | [`alpn_encode_kat`](#references) |
| 18 | `signed_certificate_timestamp` | CH, CR, Cert | constante + `Extension.Unknown` | — (CT v1.1) |
| 27 | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` | [`cert_compress_rfc8879`](#references) |
| 28 | `record_size_limit` | CH, EE | `Extension.RecordSizeLimitExt` | [`quic_tp_record_size_ext_kat`](#references) |
| 41 | `pre_shared_key` | CH (dernier), SH | `core.net.tls13.handshake.psk` | [`psk_extension_encode_kat`](#references) |
| 42 | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` | [`encrypted_extensions_encode`](#references), [`nst_early_data_ext_kat`](#references) |
| 43 | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `Server` | [`supported_groups_versions_kat`](#references) |
| 44 | `cookie` | CH, HRR | `Extension.CookieExt` | [`psk_cookie_status_ext_kat`](#references) |
| 45 | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` | [`psk_cookie_status_ext_kat`](#references), [`psk_ke_mode`](#references) |
| 49 | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` | [`psk_cookie_status_ext_kat`](#references), [`post_handshake_auth_typecheck`](#references) |
| 50 | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` | [`signature_algorithms_cert_ext_kat`](#references) |
| 51 | `key_share` | CH, SH, HRR | `KeyShareClient` / `Server` / `HelloRetryRequest` | [`key_share_extension_kat`](#references) |
| 57 | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` | [`quic_tp_record_size_ext_kat`](#references) |

`decode_extension` conserve `compress_certificate` (27), `pre_shared_key` (41)
et `signed_certificate_timestamp` (18) comme charges utiles `Extension.Unknown`,
tandis que des codecs dédiés dans `core.net.tls13.cert_compress` et
`core.net.tls13.handshake.psk` encodent et décodent directement les corps
RFC 8879 et RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` sélectionne l'un
des 16 identifiants GREASE à partir des quatre bits de poids faible de son
entrée `UInt64`. Par exemple, l'entrée `2` s'encode en `2a 2a 00 00`, un
identifiant suivi d'un corps de longueur nulle. Le décodeur d'extensions
préserve l'identifiant et le corps d'une extension inconnue lors du
réencodage. Un corps tronqué renvoie `CodecError.Truncated`.

## Key share (§4.2.8) — trois porteurs {#key-share-4-2-8-three-carriers}

L'extension `key_share` adopte trois formats de fil structurellement distincts
selon le message porteur :

```
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   ← répété pour chaque groupe proposé

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   ← unique partage sélectionné

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                   ← aucun matériel de clé
```

Variantes ADT (les champs ont une visibilité
`public(in core.net.tls13.handshake)`) :

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) définit les codes
pour `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`),
`Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`),
`Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) et `Unknown(UInt16)`.
`NamedGroup.is_supported()` renvoie `true` pour les groupes activement
négociés : `X25519`, `Secp256r1` et `Secp384r1`. Voir
[`named_group_codepoints`](#references).

## `signature_algorithms` contre `signature_algorithms_cert` (§4.2.3) {#signature-algorithms-vs-signaturealgorithmscert-4-2-3}

Deux extensions au *format de fil identique* mais aux identifiants distincts :

- `signature_algorithms` (13) — liste acceptée par le pair pour la signature
  `CertificateVerify` de son interlocuteur.
- `signature_algorithms_cert` (50) — liste acceptée par le pair pour les
  signatures portées par la *chaîne de certificats* elle-même. En son absence,
  la liste de l'autre extension s'applique.

```
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] × N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`, §4.2.3 / §4.4.3) définit des
variantes telles que `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`,
`RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme`, ainsi que des
variantes réservées aux certificats comme `RsaPkcs1Sha256`. Un schéma est
licite pour `CertificateVerify` si et seulement s'il est postérieur à TLS 1.2
(ni SHA-1, ni RSA PKCS#1 v1.5, ni `Unknown`) ;
`SignatureScheme.is_valid_for_certificate_verify()` applique ce filtre.

## `supported_versions` (§4.2.1) — deux porteurs {#supported-versions-4-2-1-two-carriers}

```
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] × N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 vaut `0x0304` (`TLS_1_3`) ; `ClientHello.legacy_version` vaut toujours
`0x0303` (sentinelle `LEGACY_VERSION_TLS_1_2`). La version négociée figure
dans cette extension. Les sentinelles de rétrogradation dans
`core.net.tls13.version` (§4.1.3) complètent la vérification :
`DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) et `DOWNGRADE_SENTINEL_TLS11`
(`"DOWNGRD\x00"`) occupent les 8 derniers octets de `ServerHello.random` et
déclenchent une interruption lorsqu'un client TLS 1.3 les détecte.

## Clé pré-partagée (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` fournit les structures de reprise
(`PskIdentity`, `OfferedPsks`, `encode_identities`, `encode_binders`,
`encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder`,
`obfuscated_ticket_age`) :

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

Calcul du binder (§4.2.11.2) :

```
binder_key    = Derive-Secret(early_secret, "res binder" | "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key,
                          Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(CH1)` correspond à tout ce qui précède le bloc des binders, sans
l'inclure. Utilisez `BinderFlavor.ResumptionBinder` pour les tickets issus de
`NewSessionTicket`, et `BinderFlavor.ExternalBinder` pour les PSK provisionnées
en externe.

`obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcule
`(elapsed_ms as UInt32).wrapping_add(ticket_age_add)` pour masquer l'âge réel
du ticket aux observateurs passifs.

Voir [`psk_extension_encode_kat`](#references) et
[`binder_flavor_label`](#references).

## Données anticipées (§4.2.10) — trois formes {#early-data-4-2-10-three-forms}

Un même identifiant d'extension (42) apparaît sur trois messages porteurs avec
deux formes sur le fil :

- **ClientHello + EncryptedExtensions :** corps vide (0 octet), décodé en
  `EarlyDataIndication.EarlyDataClient`.
- **NewSessionTicket :** `max_early_data_size` sur 4 octets (`UInt32`
  big-endian) annonçant le quota 0-RTT pour la reprise suivante.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

Voir [`nst_early_data_ext_kat`](#references) et
[`early_data_budget`](#references).

## Paramètres de transport QUIC (RFC 9001 §8.2) {#quic-transport-parameters-rfc-9001-8-2}

L'extension d'identifiant 57 (`EXT_QUIC_TRANSPORT_PARAMETERS`) encapsule une
chaîne d'octets opaque contenant les paramètres de transport QUIC encodés par
`core.net.quic.transport_params.encode` :

```
[0x00 0x39] [outer_len u16] [body bytes]
```

La couche TLS transmet les octets tels quels ; QUIC les analyse et les valide
durant la poignée de main. Voir [`quic_tp_record_size_ext_kat`](#references).

## Limite de taille d'enregistrement (RFC 8449) {#record-size-limit-rfc-8449}

```
[0x00 0x1C] [0x00 0x02] [limit u16]
```

Annonce la taille maximale de texte clair d'enregistrement que l'émetteur
accepte de recevoir (`Extension.RecordSizeLimitExt { limit }`). Le plafond de
texte clair interne TLS 1.3 est de 16384 (2¹⁴) ; `limit` DOIT être au moins 64
afin d'éviter toute fragilité sur la taille des alertes. Voir
[`quic_tp_record_size_ext_kat`](#references).

## Transmission transparente d'extensions inconnues {#unknown-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` conserve tout type
d'extension que `core.net.tls13.handshake.extension` ne décode pas
structurellement, assurant la prise en charge des valeurs GREASE et la
compatibilité ascendante avec les extensions non reconnues du pair. Ses champs
sont privés dans `core.net.tls13.handshake.extension` ; les appelants
construisent les extensions GREASE transparentes avec `grease_extension` ou
reçoivent des valeurs `Extension.Unknown` de `decode_extension` pour les
retransmettre à `encode_extension` :

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};

let ext = grease_extension(2_u64);
let mut out: List<Byte> = [];
encode_extension(&ext, &mut out)?; // [0x2A, 0x2A, 0x00, 0x00]
```

## Références {#references}

- `vcs/specs/L2-standard/net/tls13/extension_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/extension_id_codepoints.vr`
- `vcs/specs/L2-standard/net/tls13/sni_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/alpn_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/supported_groups_versions_kat.vr`
- `vcs/specs/L2-standard/net/tls13/certificate_request_encode.vr`
- `vcs/specs/L2-standard/net/tls13/encrypted_extensions_encode.vr`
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

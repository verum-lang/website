---
sidebar_position: 3
title: "Extensions TLS 1.3 (RFC 8446 §4.2)"
description: "Catalogue complet des extensions TLS 1.3 avec format sur le fil, règles de porteur, GREASE, PSK, données précoces et paramètres de transport QUIC."
status: unverified
status_detail: "Les codecs d’extensions et les fonctions auxiliaires GREASE sont implémentés dans core.net.tls13.handshake.{extension, grease, psk} et core.net.tls13.cert_compress ; les suites de points de code named_group, sig_scheme et version sont stables tandis que les suites d’extensions restent non vérifiées."
locale: "fr"
canonicalId: "stdlib/net/tls/extensions"
canonicalSha256: "b33958831124cfc4"
slug: "/fr/docs/stdlib/net/tls/extensions"
---

# Extensions TLS 1.3 — RFC 8446 §4.2 {#tls-1-3-extensions-rfc-8446-4-2}

`core.net.tls13.handshake.extension` expose le type somme `Extension` et le codec sensible au contexte utilisé à travers les messages de poignée de main TLS 1.3. `decode_extensions_block(reader, ctx)` aiguille selon `ExtensionContext` (`ClientHelloCtx`, `ServerHelloCtx`, `HelloRetryRequestCtx`, `EncryptedExtensionsCtx`, `CertificateCtx`, `CertificateRequestCtx`, `NewSessionTicketCtx`) afin que les extensions sensibles au contexte (`supported_versions`, `key_share`, `early_data`) se décodent vers leur variante porteuse exacte.

Chaque extension enveloppe son corps dans un identifiant de type grand-boutiste sur 16 bits et une longueur en octets sur 16 bits :

```text
[ExtensionType u16] [outer_len u16] [body ...]
```

## Démarrage rapide {#quick-start}

Générez une extension GREASE RFC 8701 et validez les groupes nommés ainsi que les schémas de signature TLS 1.3 pris en charge sans ouvrir de socket :

```verum
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.named_group.{NamedGroup};
mount core.net.tls13.sig_scheme.{SignatureScheme};

fn main() {
    let ext = grease_extension(2_u64);
    assert(NamedGroup.X25519.is_supported());
    assert(NamedGroup.Secp256r1.is_supported());
    assert(SignatureScheme.Ed25519Scheme.is_valid_for_certificate_verify());
    assert(!SignatureScheme.RsaPkcs1Sha256.is_valid_for_certificate_verify());
    let _e = ext;
    print("tls13 extensions ok\n");
}
```

## Catalogue des extensions {#extension-catalogue}

| ID | Nom | Porteurs | Codec / représentation |
| ---: | --- | --- | --- |
| `0` | `server_name` | CH, EE | `Extension.ServerNameExt` |
| `5` | `status_request` | CH, CR, Cert, CertEntry | `Extension.StatusRequestExt` |
| `10` | `supported_groups` | CH, EE | `Extension.SupportedGroupsExt` |
| `13` | `signature_algorithms` | CH, CR | `Extension.SignatureAlgorithmsExt` |
| `16` | `application_layer_protocol_negotiation` | CH, EE | `Extension.AlpnExt` |
| `18` | `signed_certificate_timestamp` | CH, CR, Cert | Préservé en tant que `Extension.Unknown` |
| `27` | `compress_certificate` (RFC 8879) | CH | `core.net.tls13.cert_compress` |
| `28` | `record_size_limit` (RFC 8449) | CH, EE | `Extension.RecordSizeLimitExt` |
| `41` | `pre_shared_key` | CH (dernier), SH | `core.net.tls13.handshake.psk` |
| `42` | `early_data` | CH, EE, NST | `Extension.EarlyDataExt` |
| `43` | `supported_versions` | CH, SH, HRR | `SupportedVersionsClient` / `SupportedVersionsServer` |
| `44` | `cookie` | CH, HRR | `Extension.CookieExt` |
| `45` | `psk_key_exchange_modes` | CH | `Extension.PskKeyExchangeModesExt` |
| `49` | `post_handshake_auth` | CH | `Extension.PostHandshakeAuthExt` |
| `50` | `signature_algorithms_cert` | CH, CR | `Extension.SignatureAlgorithmsCertExt` |
| `51` | `key_share` | CH, SH, HRR | `KeyShareClient` / `KeyShareServer` / `KeyShareHelloRetryRequest` |
| `57` | `quic_transport_parameters` (RFC 9001 §8.2) | CH, EE | `Extension.QuicTransportParametersExt` |

`decode_extension` préserve `compress_certificate` (`27`), `pre_shared_key` (`41`) et `signed_certificate_timestamp` (`18`) comme charges utiles `Extension.Unknown`, tandis que des codecs dédiés dans `core.net.tls13.cert_compress` et `core.net.tls13.handshake.psk` encodent et décodent directement leurs corps RFC 8879 et RFC 8446 §4.2.11.

`core.net.tls13.handshake.grease.grease_extension(entropy)` sélectionne l’un des 16 identifiants GREASE RFC 8701 à partir des quatre bits de poids faible de son entrée `UInt64` (par exemple, `2` s’encode en `2a 2a 00 00`). Les extensions inconnues conservent leur identifiant et leur corps brut à travers le décodage/ré-encodage ; les corps tronqués renvoient `CodecError.Truncated`.

## Partage de clé (§4.2.8) — trois porteurs {#key-share-4-2-8-three-carriers}

`key_share` possède trois dispositions filaires distinctes selon le message porteur :

```text
ClientHello:
  [0x00 0x33] [outer_len] [list_len u16]
  [group u16] [kx_len u16] [kx bytes]   // répété par groupe proposé

ServerHello:
  [0x00 0x33] [outer_len]
  [group u16] [kx_len u16] [kx bytes]   // unique part sélectionnée

HelloRetryRequest:
  [0x00 0x33] [0x00 0x02]
  [selected_group u16]                  // aucun matériel de clé
```

Les variantes correspondantes d’`Extension` (les champs ont une visibilité `public(in core.net.tls13.handshake)`) :

```verum
public type Extension is
    // ...
    | KeyShareClient { public(in core.net.tls13.handshake) shares: List<KeyShareEntry> }
    | KeyShareServer { public(in core.net.tls13.handshake) share: KeyShareEntry }
    | KeyShareHelloRetryRequest { public(in core.net.tls13.handshake) selected_group: NamedGroup };
```

`NamedGroup` (`core.net.tls13.named_group`, RFC 8446 §4.2.7) définit les points de code pour `X25519` (`0x001D`), `Secp256r1` (`0x0017`), `Secp384r1` (`0x0018`), `Secp521r1` (`0x0019`), `X448` (`0x001E`), `Ffdhe2048` (`0x0100`), `Ffdhe3072` (`0x0101`), `Ffdhe4096` (`0x0102`) et `Unknown(UInt16)`. `NamedGroup.is_supported()` renvoie `true` pour `X25519`, `Secp256r1` et `Secp384r1` ; `LocalDhePool` et `compute_dhe` effectuent actuellement l’échange de clés pour `X25519` et `Secp256r1` (passer `Secp384r1` renvoie `TlsError.IllegalParameter`).

## `signature_algorithms` vs `signature_algorithms_cert` (§4.2.3) {#signaturealgorithms-vs-signaturealgorithmscert-4-2-3}

Les deux extensions partagent la même disposition sur le fil sous des identifiants différents :

- `signature_algorithms` (`13`) — schémas acceptés pour la signature `CertificateVerify` du pair.
- `signature_algorithms_cert` (`50`) — schémas acceptés pour les signatures sur la chaîne de certificats elle-même (prend `signature_algorithms` par défaut en son absence).

```text
[ext_id u16] [outer_len u16] [list_len u16] [scheme u16] * N
```

`SignatureScheme` (`core.net.tls13.sig_scheme`) inclut `EcdsaSecp256r1Sha256`, `EcdsaSecp384r1Sha384`, `RsaPssRsaeSha256`, `RsaPssPssSha256`, `Ed25519Scheme` et des schémas réservés aux certificats tels que `RsaPkcs1Sha256`. `SignatureScheme.is_valid_for_certificate_verify()` rejette SHA-1, RSA PKCS#1 v1.5 et `Unknown`.

## `supported_versions` (§4.2.1) — deux porteurs {#supportedversions-4-2-1-two-carriers}

```text
ClientHello:
  [0x00 0x2B] [outer_len u16] [list_len u8]
  [version u16] * N

ServerHello / HRR:
  [0x00 0x2B] [0x00 0x02] [selected_version u16]
```

TLS 1.3 vaut `0x0304` (`TLS_1_3`), tandis que `ClientHello.legacy_version` reste `0x0303` (`LEGACY_VERSION_TLS_1_2`). `core.net.tls13.version` définit également `DOWNGRADE_SENTINEL_TLS12` (`"DOWNGRD\x01"`) et `DOWNGRADE_SENTINEL_TLS11` (`"DOWNGRD\x00"`) pour la détection de rétrogradation RFC 8446 §4.1.3.

## Clé pré-partagée (§4.2.11) {#pre-shared-key-4-2-11}

`core.net.tls13.handshake.psk` expose `PskIdentity`, `OfferedPsks`, `BinderFlavor`, `encode_identities`, `encode_binders`, `encode_offered_psks`, `derive_binder_key`, `compute_binder`, `verify_binder` et `obfuscated_ticket_age` :

```text
OfferedPsks {
    identities<7..2^16-1> {
        opaque identity<1..2^16-1>,
        uint32 obfuscated_ticket_age,
    }
    binders<33..2^16-1> {
        opaque binder<32..255>   // un par identité, sortie HMAC-Hash
    }
}
```

Dérivation du lieur (§4.2.11.2) :

```text
binder_key    = Derive-Secret(early_secret, "res binder" ou "ext binder", "")
finished_key  = HKDF-Expand-Label(binder_key, "finished", "", Hash.len)
binder        = HMAC-Hash(finished_key, Transcript-Hash(Truncate(ClientHello1)))
```

`Truncate(ClientHello1)` couvre tout ce qui précède et exclut le bloc des lieurs. Sélectionnez `BinderFlavor.ResumptionBinder` pour les tickets de session et `BinderFlavor.ExternalBinder` pour les PSK fournies de manière externe. `obfuscated_ticket_age(elapsed_ms, ticket_age_add)` calcule `(elapsed_ms as UInt32).wrapping_add(ticket_age_add)`.

## Données précoces (§4.2.10) {#early-data-4-2-10}

L’identifiant d’extension `42` apparaît sur trois porteurs avec deux formes filaires :

- **`ClientHello` et `EncryptedExtensions` :** corps vide (0 octet), représenté par `EarlyDataIndication.EarlyDataClient`.
- **`NewSessionTicket` :** `max_early_data_size` grand-boutiste sur 4 octets (`UInt32`), annonçant le budget maximal en octets de 0-RTT pour la reprise.

```verum
public type EarlyDataIndication is
      EarlyDataClient
    | EarlyDataTicket { max_early_data_size: UInt32 };
```

## Paramètres de transport QUIC (RFC 9001 §8.2) et limite de taille d’enregistrement (RFC 8449) {#quic-transport-parameters-rfc-9001-8-2-and-record-size-limit-rfc-8449}

- **`quic_transport_parameters` (`57`) :** encapsule la séquence opaque d’octets produite par `core.net.quic.transport_params.encode` et la transmet telle quelle entre la poignée de main TLS 1.3 et QUIC.
- **`record_size_limit` (`28`) :** porte une limite sur 16 bits (`Extension.RecordSizeLimitExt { limit }`), bornée supérieurement par `16384` (2¹⁴) et recommandée à au moins `64` pour éviter la fragmentation des alertes.

## Transmission directe des extensions inconnues et GREASE {#unknown-and-grease-extension-passthrough}

`Extension.Unknown { ext_type: UInt16, data: List<Byte> }` préserve les extensions non reconnues pour GREASE et la compatibilité ascendante. Ses champs sont privés à `core.net.tls13.handshake.extension` ; les appelants construisent des valeurs GREASE avec `grease_extension` ou passent des valeurs `Extension.Unknown` décodées directement à `encode_extension` :

```verum
mount core.collections.List;
mount core.net.tls13.handshake.extension.{encode_extension};
mount core.net.tls13.handshake.grease.{grease_extension};
mount core.net.tls13.handshake.codec.{CodecError};

fn encode_grease() -> Result<List<Byte>, CodecError> {
    let ext = grease_extension(2_u64);
    let mut out: List<Byte> = [];
    encode_extension(&ext, &mut out)?;  // [0x2A, 0x2A, 0x00, 0x00]
    Result.Ok(out)
}
```

## Voir aussi {#see-also}

- [Aperçu de `core.net.tls13`](/fr/docs/stdlib/net/tls/) — carte des modules et statut de conformité.
- [Machine à états de poignée de main](/fr/docs/stdlib/net/tls/handshake) — comment les extensions pilotent `ClientSm` et `ServerSm`.
- [Paramètres de transport QUIC](/fr/docs/stdlib/net/quic/transport-params) — format sur le fil transporté dans l’extension `57`.

---
sidebar_position: 5
title: Couche d'enregistrement TLS 1.3 (RFC 8446 §5)
description: Cadrage du texte en clair externe, bourrage du texte en clair interne, scellement/ouverture AEAD et théorème V8 de monotonie de séquence.
locale: "fr"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "bbc5e125eed1c6ac"
slug: "/fr/docs/stdlib/net/tls/record-layer"
---

# Couche d'enregistrement TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implémente l'encapsulation en enregistrements qui se
situe entre l'émission des messages de poignée de main et le réseau. Elle
possède deux porteurs :

- **TLSPlaintext** — enregistrements pré-chiffrement (début de poignée de main,
  ChangeCipherSpec factice pour compatibilité avec les middleboxes).
- **TLSCiphertext** — enregistrements scellés par AEAD après installation des clés.

## Enregistrement externe (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, l'un de {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Points de code `ContentType` :

| Code | Nom | Usage |
|:---:|-----|-------|
| 20 | `ChangeCipherSpec` | Factice historique, compatibilité middlebox §D.4 |
| 21 | `Alert` | Alertes d'avertissement/fatales (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Type externe de tous les enregistrements chiffrés |

Constantes : `legacy_record_version` vaut TOUJOURS `0x0303` sur le fil
(sentinelle TLS 1.2 — la véritable version est négociée via
`supported_versions`).

Plafond de longueur de fragment : `MAX_PLAINTEXT_SIZE = 16384` (2¹⁴).
L'encodeur rejette les fragments plus grands avec
`RecordEncodeError.FragmentTooLarge`.

```verum
mount core.net.tls13.record.plaintext.{
    TlsPlaintext, MAX_PLAINTEXT_SIZE, MAX_CIPHERTEXT_SIZE,
};

let rec = TlsPlaintext {
    content_type: ContentType.Handshake,
    fragment:     hs_message_bytes,
};
let mut out: List<Byte> = [];
rec.encode(&mut out)?;
```

Agencement exact à l'octet pour un enregistrement Handshake vide :

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type ver. hist.  longueur = 0
```

Voir [`tls_plaintext_encode_kat`](#references).

## Texte en clair interne (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Après installation des clés, le fil transporte du texte chiffré ; le bloc
interne déchiffré a la forme suivante :

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← type réel
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

Le ContentType *externe* est toujours `ApplicationData` (23) quel que soit le
type interne. Après déchiffrement, l'analyseur parcourt les octets nuls de
fin à rebours pour trouver le véritable octet `ContentType` :

```verum
public fn build_inner_plaintext(content: &[Byte],
                                 content_type: ContentType,
                                 padding_len: Int) -> List<Byte>;

public fn parse_inner_plaintext(inner: &[Byte])
    -> Result<(ContentType, List<Byte>), RecordDecodeError>;
```

Conditions de rejet (§5.1 dernier paragraphe) :

- **Bloc tout à zéro** → `NoContentType` (rien d'autre que du bourrage).
- **ContentType final = 0 (Invalid)** → `InvalidInnerType`.

Voir [`inner_plaintext_roundtrip`](#references).

## Scellement / ouverture AEAD (§5.2) {#aead-seal-open-5-2}

Un `AeadState` par direction conserve la clé de trafic + l'IV + le compteur de
séquence strictement croissant :

```verum
public type AeadState is {
    kind: AeadKind,              // Aes128Gcm | Aes256Gcm | ChaCha20Poly1305 | ...
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce par enregistrement (§5.3) :

```
nonce = iv XOR pad_left_64(seq, 12 octets)
```

`seq` est combiné par XOR avec les *8 derniers octets* de `iv` ; les 4
premiers octets de `iv` restent inchangés.

`AeadState.seal(content, content_type, padding_len)` :

1. Construire le texte en clair interne.
2. Calculer AAD = en-tête externe de 5 octets `[23, 0x03, 0x03, len_hi, len_lo]`
   où `len = inner.len() + tag_len`.
3. Calculer le nonce comme ci-dessus.
4. `ciphertext = AEAD_seal(key, nonce, aad, inner_plaintext)`.
5. Émettre l'en-tête externe + le texte chiffré.
6. `seq += 1`.

`AeadState.open(record)` :

1. Vérifier le type externe et la longueur encodée, puis séparer l'en-tête de
   cinq octets du texte chiffré et de l'étiquette.
2. Dériver le nonce à partir de l'IV statique et du numéro de séquence courant.
3. Authentifier le texte chiffré avec l'en-tête reçu comme données associées.
   Une étiquette invalide renvoie `Tls13RecordError.AeadFailure` et préserve le
   numéro de séquence.
4. Une fois l'authentification réussie, incrémenter le numéro de séquence et
   analyser le type de contenu interne ainsi que la charge utile. Un texte en
   clair interne malformé renvoie `Tls13RecordError.InnerPlaintextMalformed`
   après l'incrémentation.

L'arithmétique de séquence est spécifiée dans [`v8_aead_seq_theorem`](#references).

## Catalogue d'erreurs {#error-catalogue}

Importez `Tls13RecordError` depuis `core.net.tls13` pour filtrer les échecs de
la couche d'enregistrement.

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `AeadFailure` — échec de vérification de l'étiquette ; altération ou mauvaise
  clé. Les deux tests dans [`aead_state_roundtrip`](#references) couvrent ce cas.
- `BadContentType` — le type de l'enregistrement externe reçu ≠
  `ApplicationData` après installation des clés.

## Familles de chiffrement AEAD {#aead-cipher-families}

```verum
public type AeadKind is
    | Aes128Gcm                  // clé 16, étiquette 16 — obligatoire §9.1
    | Aes256Gcm                  // clé 32, étiquette 16 — recommandé §9.1
    | ChaCha20Poly1305           // clé 32, étiquette 16 — obligatoire §9.1
    | Aes128Ccm                  // clé 16, étiquette 16 — optionnel
    | Aes128Ccm8                 // clé 16, étiquette 8  — optionnel (IoT)
    | Unknown;
```

`AeadKind.{key_len,iv_len,tag_len}` exposent les paramètres de taille ;
`iv_len` vaut toujours 12 pour TLS 1.3. Voir [`aead_kind_sizes`](#references).

## Fragmentation (§5.1) {#fragmentation-5-1}

Un message de poignée de main plus grand que `MAX_PLAINTEXT_SIZE` est découpé
sur plusieurs enregistrements ; le récepteur réassemble en mettant en tampon
les enregistrements `Handshake` jusqu'à ce que le champ de longueur interne
corresponde. Voir [`fragment_reassembler`](#references) et
[`seal_all_fragmenting`](#references).

## Références {#references}

- `vcs/specs/L2-standard/net/tls13/tls_plaintext_encode_kat.vr`
- `vcs/specs/L2-standard/net/tls13/inner_plaintext_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_state_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/aead_kind_sizes.vr`
- `vcs/specs/L2-standard/net/tls13/content_type_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/fragment_reassembler.vr`
- `vcs/specs/L2-standard/net/tls13/seal_all_fragmenting.vr`
- `vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr`
- `vcs/specs/L2-standard/net/tls13/alert_roundtrip.vr`
- `vcs/specs/L2-standard/net/tls13/alert_close_notify.vr`

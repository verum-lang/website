---
sidebar_position: 5
title: "Couche d'enregistrements TLS 1.3 (RFC 8446 §5)"
description: "Encadrement du texte clair externe, bourrage du texte clair interne, scellement/ouverture AEAD et monotonie du compteur de séquence."
locale: "fr"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "814922ff03a0554c"
slug: "/fr/docs/stdlib/net/tls/record-layer"
---

# Couche d'enregistrements TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implémente l'encapsulation d'enregistrements située
entre l'émission des messages de poignée de main et le réseau. Elle dispose de
deux porteurs :

- **TLSPlaintext** — enregistrements avant chiffrement (début de poignée de
  main, `ChangeCipherSpec` factice pour la compatibilité avec les équipements
  intermédiaires).
- **TLSCiphertext** — enregistrements scellés par AEAD après l'installation des
  clés.

## Enregistrement externe (TLSPlaintext, §5.1) {#outer-record-tlsplaintext-5-1}

```
struct {
    ContentType type;            ← u8, parmi {20, 21, 22, 23}
    ProtocolVersion legacy_record_version = 0x0303;
    uint16 length;
    opaque fragment[TLSPlaintext.length];
} TLSPlaintext;
```

Points de code `ContentType` (`core.net.tls13.record.content_type`) :

| Code | Nom | Usage |
|:---:|------|-----|
| 0 | `Invalid` | Jamais émis ; rejeté à la réception |
| 20 | `ChangeCipherSpec` | Factice hérité, compatibilité §D.4 avec les équipements intermédiaires |
| 21 | `Alert` | Alertes d'avertissement ou fatales (RFC 8446 §6) |
| 22 | `Handshake` | ClientHello, ServerHello, ... |
| 23 | `ApplicationData` | Type externe de tous les enregistrements chiffrés |
| autre | `Unknown(UInt8)` | Point de code réseau non reconnu |

Constantes : `legacy_record_version` vaut toujours `0x0303` sur le réseau (la
sentinelle TLS 1.2 — la version réelle est négociée via `supported_versions`).

Plafonds de longueur de fragment dans `core.net.tls13.record.plaintext` :
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) et `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rejette les fragments supérieurs à
`MAX_PLAINTEXT_SIZE` avec `RecordEncodeError.FragmentTooLarge(Int)`. Les champs
de `TlsPlaintext` sont `public(in core.net)`, de sorte que les enregistrements
en clair sont construits par les couches de poignée de main et de session au
sein de `core.net` :

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Disposition exacte à l'octet près pour un enregistrement `Handshake` vide :

```
[0x16] [0x03 0x03] [0x00 0x00]
  ^^   ^^^^^^^^^^^ ^^^^^^^^^^^
  type ver. hérit. longueur = 0
```

Voir [`tls_plaintext_encode_kat`](#references).

## Texte clair interne (TLSInnerPlaintext, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Après l'installation des clés, le réseau transporte du texte chiffré ; le bloc
interne déchiffré a la forme suivante :

```
struct {
    opaque     content[TLSPlaintext.length];
    ContentType type;                          ← type réel
    uint8      zeros[length_of_padding];
} TLSInnerPlaintext;
```

Le `ContentType` *externe* vaut toujours `ApplicationData` (23), quel que soit
le type interne. Après déchiffrement, `parse_inner_plaintext` parcourt les
octets nuls finaux à rebours pour trouver le véritable octet `ContentType` :

```verum
mount core.net.tls13.record.content_type.ContentType;
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext,
};

fn roundtrip_inner() {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice()).unwrap();
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
}
```

Conditions de rejet (`RecordDecodeError` dans `core.net.tls13.record.plaintext`) :

- **`RecordDecodeError.NoContentType`** — bloc vide ou entièrement composé de
  zéros (uniquement du bourrage ; aucun octet de type de contenu non nul
  n'existe).
- **`RecordDecodeError.InvalidInnerType`** — variante d'erreur réservée lorsque
  le type de contenu interne décodé vaut `ContentType.Invalid` (`0`).

Voir [`inner_plaintext_roundtrip`](#references).

## Scellement / ouverture AEAD (§5.2) {#aead-seal-open-5-2}

Pour chaque direction, `AeadState` détient la clé de trafic, l'IV statique et le
compteur de séquence strictement croissant (les champs sont privés ; construisez
l'état avec `AeadState.new(kind, key, iv)` et inspectez le compteur avec
`seq(&self)`) :

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce par enregistrement (§5.3) :

```
nonce = iv XOR pad_left_64(seq, 12 bytes)
```

`seq` est combiné par OU exclusif (XOR) en ordre d'octets gros-boutiste
(big-endian) avec les *8 derniers octets* de `iv` ; les 4 premiers octets de
`iv` restent inchangés.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>` :

1. Retourne `Tls13RecordError.SequenceOverflow` si
   `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Construit le texte clair interne (`content || content_type || zeros[padding_len]`).
   Rejette avec `Tls13RecordError.PlaintextTooLarge(inner.len())` si
   `inner.len() > MAX_PLAINTEXT_SIZE` (un enregistrement sans bourrage transporte
   donc au plus `MAX_PLAINTEXT_SIZE - 1` octets de contenu).
3. Calcule l'AAD = l'en-tête externe de 5 octets
   `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]` où `ct_len = inner.len() + tag_len`.
4. Calcule le nonce comme ci-dessus et scelle `inner` avec `(key, nonce, aad)`.
5. Incrémente `seq += 1` et émet l'en-tête externe suivi du texte chiffré.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>` :

1. Rejette avec `SequenceOverflow` si `seq >= 0xFFFFFFFFFFFFFFFF_u64`, et avec
   `CiphertextTooShort` si `record.len() < 5 + tag_len`.
2. Exige le type externe `ApplicationData` (sinon `BadContentType`). Vérifie que
   la longueur d'en-tête sur 16 bits vérifie `ct_len <= MAX_CIPHERTEXT_SIZE` et
   `record.len() == 5 + ct_len` (sinon `CiphertextTooShort`).
3. Dérive le nonce à partir de l'IV statique et du numéro de séquence courant,
   puis authentifie le texte chiffré avec l'en-tête externe de 5 octets comme
   AAD. Un tag invalide ou une mauvaise clé retourne
   `Tls13RecordError.AeadFailure` et laisse `seq` inchangé.
4. Une fois l'authentification réussie, incrémente `seq += 1` et analyse le type
   de contenu interne ainsi que la charge utile. Un texte clair interne mal
   formé retourne `Tls13RecordError.InnerPlaintextMalformed` après
   l'incrémentation.

Le contrat de monotonie du compteur de séquence est vérifié dans
[`v8_aead_seq_theorem`](#references).

## Catalogue des erreurs {#error-catalogue}

Importez `Tls13RecordError` depuis `core.net.tls13` (ou `core.net.tls13.record`)
pour traiter les erreurs de la couche d'enregistrements :

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

- `SequenceOverflow` — le compteur de séquence a atteint le maximum de `UInt64`
  (`2⁶⁴ − 1`) ; l'appelant doit renouveler les clés ou fermer la connexion.
- `AeadFailure` — la vérification du tag a échoué, la longueur de clé ne
  correspond pas à `AeadKind`, ou la famille de chiffrement n'est pas prise en
  charge pour le scellement ou l'ouverture. Les cas d'altération et de mauvaise
  clé sont tous deux couverts dans [`aead_state_roundtrip`](#references).
- `PlaintextTooLarge(Int)` — la longueur du texte clair interne a dépassé
  `MAX_PLAINTEXT_SIZE`.
- `CiphertextTooShort` — enregistrement plus court que `5 + tag_len`, champ de
  longueur supérieur à `MAX_CIPHERTEXT_SIZE`, ou incohérence entre la longueur
  externe et la longueur du tampon.
- `BadContentType` — le type de l'enregistrement externe reçu est différent de
  `ApplicationData` après l'installation des clés.
- `InnerPlaintextMalformed` — la charge utile authentifiée ne contenait aucun
  `ContentType` interne valide.

## Familles de chiffrement AEAD {#aead-cipher-families}

```verum
public type AeadKind is
      Aes128Gcm                  // clé 16, tag 16 — obligatoire §9.1
    | Aes256Gcm                  // clé 32, tag 16 — recommandé §9.1
    | ChaCha20Poly1305           // clé 32, tag 16 — obligatoire §9.1
    | Aes128Ccm                  // clé 16, tag 16 — analysé, non négocié
    | Aes128Ccm8                 // clé 16, tag 8  — analysé, non négocié
    | Unknown;
```

`AeadKind` expose `key_len()`, `iv_len()` (toujours `12`) et `tag_len()` (`8`
pour `Aes128Ccm8`, `16` sinon) ; voir [`aead_kind_sizes`](#references).
`AeadState.seal` et `AeadState.open` implémentent `Aes128Gcm`, `Aes256Gcm` et
`ChaCha20Poly1305` ; `Aes128Ccm`, `Aes128Ccm8` et `Unknown` sont analysés pour
le diagnostic des suites de chiffrement et retournent
`Tls13RecordError.AeadFailure` s'ils sont transmis à `seal` ou `open`.

## Fragmentation (§5.1) {#fragmentation-5-1}

`core.net.tls13.record.fragment` fournit deux utilitaires :

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` —
  découpe `data` en blocs d'au plus `MAX_PLAINTEXT_SIZE` octets et scelle chacun
  sans bourrage (une tranche vide n'émet aucun octet et n'avance pas `seq`).
  Notez que `AeadState.seal` vérifie `inner.len() <= MAX_PLAINTEXT_SIZE` après
  l'ajout de l'octet `ContentType` interne, de sorte qu'un enregistrement sans
  bourrage contient au maximum `MAX_PLAINTEXT_SIZE - 1` octets de contenu ; des
  blocs atteignant `MAX_PLAINTEXT_SIZE` octets complets déclenchent
  `PlaintextTooLarge`.
- `HandshakeReassembler` — met en tampon les charges utiles des enregistrements
  `Handshake` ouverts via `push(&mut self, bytes: &[Byte])`, indique la longueur
  en tampon avec `buffered(&self) -> Int` et extrait les messages de poignée de
  main complets encadrés sur 4 octets (1 octet de type + longueur gros-boutiste
  sur 24 bits + corps) avec `take_next(&mut self) -> Maybe<List<Byte>>`.

Voir [`fragment_reassembler`](#references) et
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

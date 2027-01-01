---
sidebar_position: 5
title: "Couche d'enregistrements TLS 1.3 (RFC 8446 §5)"
description: "Encadrement du texte clair externe, bourrage du texte clair interne, scellement/ouverture AEAD, monotonie du compteur de séquence et réassemblage des fragments de poignée de main."
status: partial
status_detail: "Toutes les suites core-tests/net/tls13/record/{aead, content_type, fragment, plaintext} et la suite chapeau core-tests/net/tls13 réussissent sous l'interpréteur, couvrant l'encadrement TlsPlaintext/TLSInnerPlaintext, le scellement/ouverture AeadState et le rejet des altérations pour AES-128-GCM et ChaCha20-Poly1305, seal_all et HandshakeReassembler ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/tls/record-layer"
canonicalSha256: "65742cf8bb819f56"
slug: "/fr/docs/stdlib/net/tls/record-layer"
---

# Couche d'enregistrements TLS 1.3 — RFC 8446 §5 {#tls-1-3-record-layer-rfc-8446-5}

`core.net.tls13.record` implémente l’encadrement d’enregistrements situé entre
les charges utiles TLS 1.3 de poignée de main ou d’application et le flux de
transport. Elle modélise deux porteurs RFC 8446 :

- **`TlsPlaintext`** — enregistrements avant chiffrement (premiers échanges de
  poignée de main et enregistrements hérités de compatibilité
  `ChangeCipherSpec`).
- **`TLSCiphertext`** — enregistrements protégés par AEAD, scellés et ouverts
  par `AeadState` après l’installation des clés de trafic.

## Démarrage rapide {#quick-start}

```verum
mount core.net.tls13.cipher_suite.{AeadKind};
mount core.net.tls13.keyschedule.schedule.{SecretBytes};
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.aead.{AeadState, Tls13RecordError};

fn main() {
    let key: List<Byte> = [
        0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8, 0x05_u8, 0x06_u8, 0x07_u8, 0x08_u8,
        0x09_u8, 0x0A_u8, 0x0B_u8, 0x0C_u8, 0x0D_u8, 0x0E_u8, 0x0F_u8, 0x10_u8,
    ];
    let iv: [Byte; 12] = [0xAA_u8; 12];

    let mut tx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key.clone()), iv);
    let mut rx = AeadState.new(AeadKind.Aes128Gcm, SecretBytes.from(key), iv);

    // Scelle avec 3 octets de bourrage interne ; le type de contenu externe vaut toujours 23 (ApplicationData).
    let mut rec = tx.seal(b"hello tls13", ContentType.ApplicationData, 3).unwrap();
    assert_eq(rec[0], 23_u8);
    assert_eq(tx.seq(), 1_u64);

    // Une étiquette altérée échoue avec AeadFailure sans faire avancer rx.seq().
    let last = rec.len() - 1;
    rec[last] = rec[last] ^ 0x01_u8;
    assert(rx.open(rec.as_slice()) is Result.Err(Tls13RecordError.AeadFailure));
    assert_eq(rx.seq(), 0_u64);

    // La restauration de l'étiquette authentifie le texte clair interne et fait avancer rx.seq().
    rec[last] = rec[last] ^ 0x01_u8;
    let (inner_ct, plain) = rx.open(rec.as_slice()).unwrap();
    assert(inner_ct is ContentType.ApplicationData);
    assert_eq(plain.len(), 11);
    assert_eq(rx.seq(), 1_u64);
    print(f"tls13 aead round-trip ok: {plain.len()}B\n");
}
```

## Enregistrement externe (`TlsPlaintext`, §5.1) {#outer-record-tlsplaintext-5-1}

```text
TLSPlaintext {
    ContentType     type;                      // u8 dans {20, 21, 22, 23}
    ProtocolVersion legacy_record_version;     // toujours 0x0303 sur le fil
    uint16          length;
    opaque          fragment[length];
}
```

Points de code `ContentType` (`core.net.tls13.record.content_type`) :

| Code | Variante | Usage |
| :---: | --- | --- |
| `0` | `Invalid` | Jamais écrit ; rejeté à la réception |
| `20` | `ChangeCipherSpec` | Compatibilité avec les équipements intermédiaires hérités (§D.4) |
| `21` | `Alert` | Alertes d’avertissement et fatales (RFC 8446 §6) |
| `22` | `Handshake` | `ClientHello`, `ServerHello` et autres messages de poignée de main |
| `23` | `ApplicationData` | Type d’enregistrement externe pour tous les enregistrements TLS 1.3 chiffrés |
| autre | `Unknown(UInt8)` | Point de code filaire non reconnu |

Limites de longueur dans `core.net.tls13.record.plaintext` :
`MAX_PLAINTEXT_SIZE = 16384` (2¹⁴) et `MAX_CIPHERTEXT_SIZE = 16640`
(2¹⁴ + 256). `TlsPlaintext.encode` rejette les fragments dépassant
`MAX_PLAINTEXT_SIZE` avec `RecordEncodeError.FragmentTooLarge(Int)`. Les champs
de `TlsPlaintext` portent la visibilité `public(in core.net)` :

```verum
public type TlsPlaintext is {
    public(in core.net) content_type: ContentType,
    public(in core.net) fragment:     List<Byte>,
};

public type RecordEncodeError is
      FragmentTooLarge(Int);
```

Un enregistrement `Handshake` vide s’encode sous la forme de l’en-tête de 5
octets `[0x16, 0x03, 0x03, 0x00, 0x00]`.

## Texte clair interne (`TLSInnerPlaintext`, §5.2) {#inner-plaintext-tlsinnerplaintext-5-2}

Les enregistrements chiffrés portent toujours le type de contenu externe
`ApplicationData` (`23`). À l’intérieur du texte chiffré AEAD, la charge utile
interne déchiffrée possède l’agencement :

```text
TLSInnerPlaintext {
    opaque      content[len];
    ContentType type;                  // vrai ContentType interne
    uint8       zeros[padding_len];
}
```

`parse_inner_plaintext` balaie à rebours au-delà des octets de bourrage nuls
en queue pour localiser le véritable `ContentType` :

```verum
mount core.net.tls13.record.content_type.{ContentType};
mount core.net.tls13.record.plaintext.{
    build_inner_plaintext, parse_inner_plaintext, RecordDecodeError,
};

fn roundtrip_inner() -> Result<Int, RecordDecodeError> {
    let inner = build_inner_plaintext(
        &[0x41_u8, 0x42_u8],
        ContentType.ApplicationData,
        4,
    );
    let (content_type, payload) = parse_inner_plaintext(inner.as_slice())?;
    assert(content_type is ContentType.ApplicationData);
    assert_eq(payload.len(), 2);
    Result.Ok(payload.len())
}

fn main() {
    let n = roundtrip_inner().unwrap();
    print(f"tls13 record inner ok: {n}B\n");
}
```

Variantes d’erreur dans `RecordDecodeError` :

- `RecordDecodeError.NoContentType` — tampon déchiffré vide ou entièrement nul
  sans aucun octet de type de contenu non nul.
- `RecordDecodeError.InvalidInnerType` — le type de contenu interne décodé est
  `ContentType.Invalid` (`0`).

## Scellement et ouverture AEAD (`AeadState`, §5.2–§5.3) {#aead-seal-and-open-aeadstate-5-2-5-3}

Chaque sens de trafic possède un `AeadState` initialisé via
`AeadState.new(kind, key, iv)` (inspectez le compteur de séquence via
`seq(&self) -> UInt64`) :

```verum
public type AeadState is {
    kind: AeadKind,
    key:  SecretBytes,
    iv:   [Byte; 12],
    seq:  UInt64,
};
```

Nonce de 12 octets par enregistrement (§5.3) :

```text
nonce = iv XOR pad_left_64(seq, 12 octets)
```

`seq` est combiné par OU exclusif en ordre grand-boutiste dans les 8 derniers
octets de `iv` ; les 4 premiers octets de `iv` restent inchangés.

`AeadState.seal(&mut self, content: &[Byte], content_type: ContentType, padding_len: Int) -> Result<List<Byte>, Tls13RecordError>` :

1. Retourne `Tls13RecordError.SequenceOverflow` si `seq >= 0xFFFFFFFFFFFFFFFF_u64`.
2. Construit le texte clair interne (`content || content_type || zeros[padding_len]`).
   Retourne `Tls13RecordError.PlaintextTooLarge(inner.len())` si
   `inner.len() > MAX_PLAINTEXT_SIZE` (un enregistrement sans bourrage contient
   au plus `MAX_PLAINTEXT_SIZE - 1` octets de contenu).
3. Forme l’en-tête externe de 5 octets `[23, 0x03, 0x03, ct_len_hi, ct_len_lo]`
   (`ct_len = inner.len() + tag_len`) comme AAD.
4. Scelle `inner` sous `(key, nonce, aad)`, incrémente `seq += 1` et retourne
   `header || ciphertext`.

`AeadState.open(&mut self, record: &[Byte]) -> Result<(ContentType, List<Byte>), Tls13RecordError>` :

1. Rejette avec `SequenceOverflow` au maximum d’`UInt64`, ou `CiphertextTooShort`
   si `record.len() < 5 + tag_len`.
2. Exige le type externe `ApplicationData` (sinon `BadContentType`),
   `ct_len <= MAX_CIPHERTEXT_SIZE` et `record.len() == 5 + ct_len` (sinon
   `CiphertextTooShort`).
3. Vérifie l’étiquette AEAD en utilisant l’en-tête externe de 5 octets comme
   AAD ; un échec d’étiquette retourne `Tls13RecordError.AeadFailure` sans
   avancer `seq`.
4. Incrémente `seq += 1` et retire le bourrage/type interne ; un texte clair
   interne mal formé retourne `Tls13RecordError.InnerPlaintextMalformed`.

## Catalogue d’erreurs (`Tls13RecordError`) {#error-catalogue-tls13recorderror}

```verum
public type Tls13RecordError is
      SequenceOverflow
    | AeadFailure
    | PlaintextTooLarge(Int)
    | CiphertextTooShort
    | BadContentType
    | InnerPlaintextMalformed;
```

| Variante | Cause |
| --- | --- |
| `SequenceOverflow` | Le compteur de séquence a atteint `2⁶⁴ − 1` ; l’appelant doit renouveler les clés (`KeyUpdate`) ou fermer |
| `AeadFailure` | Échec de vérification de l’étiquette AEAD, longueur de clé incompatible avec `AeadKind` ou famille de chiffrement non prise en charge |
| `PlaintextTooLarge(Int)` | Le texte clair interne a dépassé `MAX_PLAINTEXT_SIZE` (`16384`) |
| `CiphertextTooShort` | Enregistrement plus court que `5 + tag_len`, longueur supérieure à `MAX_CIPHERTEXT_SIZE` ou longueur externe discordante |
| `BadContentType` | Le type d’enregistrement externe n’était pas `ApplicationData` (`23`) après activation du chiffrement |
| `InnerPlaintextMalformed` | Le texte clair authentifié était dépourvu d’un `ContentType` interne valide |

## Familles de chiffrement AEAD (`AeadKind`) {#aead-cipher-families-aeadkind}

```verum
public type AeadKind is
      Aes128Gcm                  // clé 16, étiquette 16 — obligatoire §9.1
    | Aes256Gcm                  // clé 32, étiquette 16 — recommandé §9.1
    | ChaCha20Poly1305           // clé 32, étiquette 16 — obligatoire §9.1
    | Aes128Ccm                  // clé 16, étiquette 16 — analysé, non négocié
    | Aes128Ccm8                 // clé 16, étiquette 8  — analysé, non négocié
    | Unknown;
```

`AeadKind` expose `key_len()`, `iv_len()` (`12`) et `tag_len()` (`8` pour
`Aes128Ccm8`, `16` sinon). `AeadState.seal` et `AeadState.open` exécutent
`Aes128Gcm`, `Aes256Gcm` et `ChaCha20Poly1305` ; `Aes128Ccm`, `Aes128Ccm8` et
`Unknown` retournent `Tls13RecordError.AeadFailure`.

## Fragmentation et réassemblage de poignée de main (`record.fragment`) {#fragmentation-and-handshake-reassembly-record-fragment}

- `seal_all(aead: &mut AeadState, content_type: ContentType, data: &[Byte]) -> Result<List<Byte>, Tls13RecordError>` — découpe `data` en morceaux et scelle chacun sans bourrage (une tranche vide n’émet aucun octet et laisse `seq` inchangé). Comme `AeadState.seal` impose `inner.len() <= MAX_PLAINTEXT_SIZE` après ajout de l’octet `ContentType` interne, des morceaux complets de `MAX_PLAINTEXT_SIZE` octets déclenchent `PlaintextTooLarge`.
- `HandshakeReassembler` — met en tampon les fragments d’enregistrements `Handshake` déchiffrés via `push(&mut self, bytes: &[Byte])`, signale la longueur en tampon via `buffered(&self) -> Int` et extrait les messages complets de poignée de main encadrés sur 4 octets via `take_next(&mut self) -> Maybe<List<Byte>>`.

## Voir aussi {#see-also}

- [Vue d'ensemble de `core.net.tls13`](/fr/docs/stdlib/net/tls/) — carte des modules et statut de conformité.
- [Calendrier de clés](/fr/docs/stdlib/net/tls/keyschedule) — dérivation des clés et IV pour `AeadState`.
- [`core.net.tls`](/fr/docs/stdlib/net#tls-transport) — `TlsStream` et délestage kTLS Linux (`enable_ktls`).

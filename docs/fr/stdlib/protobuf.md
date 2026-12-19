---
title: core.protobuf — Codec du format filaire Protocol Buffers
description: "Encodeur / décodeur bas niveau pour le format filaire canonique Protocol Buffers (google.protobuf de Google). Encodage tag / varint / fixe / délimité par longueur avec un lecteur en flux Cursor et des assistants de vue sans copie."
status: regression-only
locale: "fr"
canonicalId: "stdlib/protobuf"
canonicalSha256: "8a65d14896bc9c90"
slug: "/fr/docs/stdlib/protobuf"
---

# `core.protobuf` — Codec du format filaire Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Encodeur / décodeur bas niveau pour le format filaire canonique Protocol Buffers.
Suffisant pour construire manuellement des agencements de messages pour des clients et
serveurs gRPC ou Connect, pour s’intégrer à des services externes qui parlent
protobuf, ou pour implémenter des protocoles binaires ad hoc qui réutilisent le
vocabulaire de cadrage varint / délimité par longueur.

La génération de code pilotée par schéma (à partir de fichiers `.proto`) est un
chantier de métaprogrammation distinct ; ce module reste volontairement au niveau
filaire afin que les appelants puissent le composer avec n’importe quel TAD de leur
choix.

## Alignement sur la spécification {#spec-alignment}

| Sujet | Référence |
|-------|-----------|
| Format filaire | [Spécification du format filaire Google Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) |
| Encodage varint | Base 128 petit-boutiste ; MSB = bit de continuation |
| Encodage d’entiers signés ZigZag | `(n << 1) ^ (n >> 31)` (32 bits), `(n << 1) ^ (n >> 63)` (64 bits) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 pour `float` / `double` ; petit-boutiste |
| Délimité par longueur | Préfixe de longueur varint, puis `len` octets bruts |
| Types filaires de groupe (3, 4) | Rejetés — proto2 uniquement, dépréciés par la spécification |

## Organisation du module {#module-layout}

| Sous-module | Rôle |
|-------------|------|
| `core.protobuf.wire` | `WireType`, codecs varint / ZigZag / fixe / délimité par longueur, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Types filaires {#wire-types}

| Valeur filaire | Variante | Utilisé pour |
|----------------|----------|--------------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, message imbriqué, répétition compactée |
| 3 | *(aucune variante — rejeté)* | début de groupe proto2 ; `WireType` ne le modélise pas, et `WireType.from_u8` répond `ProtobufError.UnsupportedGroup` |
| 4 | *(aucune variante — rejeté)* | fin de groupe proto2 ; comme ci-dessus |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Encodage des tags {#tag-encoding}

Un tag est un varint égal à `(field_number << 3) | wire_type` :

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

Le numéro de champ `0` est réservé (le décodage le rejette avec
`ProtobufError.InvalidFieldNumber(0)`).

## API d’encodage {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Règles :

- `write_string` / `write_bytes` préfixent par une longueur varint, puis ajoutent
  les octets bruts (pas de revalidation UTF-8 à l’écriture — la surface `Text`
  garantit l’UTF-8 par construction).
- `write_float32` / `write_float64` émettent le motif binaire IEEE 754
  via `to_bits` + `write_fixed32 / _64` — zéro repliement, aucun aller-retour
  par `Text`.
- La composition d’un message complet suit strictement l’ordre tag-puis-charge :

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Encodage varint signé ZigZag {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Implémenté par les quatre fonctions auxiliaires pures :

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` composent `encode_zigzag_*` avec
`write_varint` ; `read_sint32` / `read_sint64` composent l’opération inverse.

## API de décodage (bas niveau) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Chacune renvoie `(decoded_value, new_pos)` afin que les appelants puissent enchaîner
les lectures sur le même tampon sans gérer de variable de position
explicite. `new_pos - pos` représente le nombre d’octets consommés.

## Lecteur en flux — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // transférer les champs inconnus
    }
}
```

Référence des méthodes de `Cursor` :

| Méthode | Retour |
|---------|--------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | entier décodé |
| `read_fixed32` / `read_fixed64` | décodé en petit-boutiste |
| `read_bool()` | `Bool` depuis un varint (`0` ↔ `false`, non nul ↔ `true`) |
| `read_string()` | `Text` validé UTF-8 (produit `InvalidUtf8` sur entrée invalide) |
| `read_bytes()` | `List<Byte>` détenu |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — vue sans copie dans `buf` |
| `skip(wire_type)` | avance au-delà d’un champ de forme inconnue |
| `at_end()` | `Bool` — vrai lorsque `pos == buf.len()` |

La forme `read_length_delim_view` est le chemin critique en performance
pour les décodeurs gRPC / Connect sans copie — les appelants découpent directement une tranche dans
le tampon source plutôt que d’allouer une nouvelle `List<Byte>`.

## Modèle d’erreurs {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Variante | Quand |
|----------|-------|
| `UnexpectedEof` | Le lecteur a atteint la fin du tampon en milieu de champ |
| `VarintOverflow` | La chaîne de continuation varint a dépassé 10 octets (plafond de la spécification) |
| `InvalidWireType { bits }` | 3 bits de poids faible hors de `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Préfixe délimité par longueur > tampon restant |
| `InvalidUtf8` | `read_string` a échoué à la validation des valeurs scalaires Unicode |
| `InvalidFieldNumber(0)` | Numéro de champ 0 (réservé par la spécification) |
| `UnsupportedGroup` | Type filaire 3 ou 4 (groupes proto2 dépréciés) |

## Notes de performance {#performance-notes}

- La lecture / écriture de varint est une boucle serrée bornée à 10 octets (le plafond
  de la spécification qui empêche le débordement de `UInt64`). `VarintOverflow` se déclenche si une
  entrée malveillante maintient le bit de continuation actif au-delà de 10 octets.
- Les lectures / écritures à largeur fixe sont de simples chargements / stockages petit-boutistes ;
  sur x86-64 elles se compilent en un `MOV` (chemin AOT) ou un memcpy de 4/8 octets
  (interpréteur).
- `read_length_delim_view` renvoie des paires `(offset, len)` afin que
  l’appelant puisse découper le tampon d’entrée sans copie — le chemin chaud
  pour gRPC sans copie.
- La validation UTF-8 dans `read_string` utilise le même AFD que
  `core.text.text.from_utf8` ; l’ASCII valide emprunte un chemin rapide.

## Transfert des champs inconnus {#unknown-field-forwarding}

Un serveur gRPC implémentant la version N du schéma doit transférer les champs
inconnus des requêtes entrantes tels quels aux services amont. L’appel
`Cursor.skip(wire_type)` avance au-delà d’un champ arbitraire
sans inspecter sa charge utile — associé à une capture continue de la plage du tampon,
cela permet à l’appelant de réémettre les octets bruts inconnus dans la
réponse.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Voir aussi {#see-also}

- [`stdlib/encoding`](/fr/docs/stdlib/encoding) — codecs JSON / CBOR /
  MessagePack / Base64 / varint lorsque le format filaire n’est pas
  protobuf.
- [`stdlib/http2`](/fr/docs/stdlib/http2) — le transport sur lequel
  reposent gRPC / Connect.
- Le [guide du langage protobuf](https://protobuf.dev/programming-guides/proto3/) de Google
  pour les conventions des schémas `.proto`.

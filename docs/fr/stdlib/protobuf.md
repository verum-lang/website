---
sidebar_position: 36
title: "core.protobuf — Codec du format filaire Protocol Buffers"
description: "Encodeur bas niveau pour le format filaire Protocol Buffers et décodeur en flux ProtobufCursor avec varint, ZigZag, largeur fixe et primitives bornées délimitées par longueur."
status: partial
status_detail: "core-tests/protobuf/wire est stable et core-tests/protobuf/error dispose d'une couverture partielle sous l'interpréteur ; la parité AOT native complète reste suivie."
locale: "fr"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/fr/docs/stdlib/protobuf"
---

# `core.protobuf` — Codec du format filaire Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` fournit un encodeur bas niveau et un décodeur en flux pour le [format filaire Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) à l’**Anneau 5 (domain)**. Il vous offre les primitives filaires nécessaires pour construire des enveloppes gRPC/Connect, interopérer avec des services protobuf externes ou cadrer des protocoles binaires personnalisés sans recourir à la génération de code.

La génération de code pilotée par schéma à partir de fichiers `.proto` reste volontairement en dehors de ce module — composez `core.protobuf` directement avec des types Verum ordinaires.

## Démarrage rapide : encoder et décoder un message {#quick-start}

Cet exemple encode un message contenant des champs varint, entier signé ZigZag, chaîne de caractères et `fixed64`, puis le décode avec `Cursor` (alias réexporté pour `ProtobufCursor`) tout en ignorant les champs inconnus :

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Choisir une primitive filaire protobuf {#choosing-a-protobuf-primitive}

| Besoin | Primitive filaire | Notes |
| --- | --- | --- |
| Entiers non négatifs, booléens et énumérations (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Varint compact en base 128 (1–10 octets) ; à éviter pour les entiers négatifs fréquents |
| Entiers signés où les valeurs négatives sont fréquentes (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Applique l’encodage ZigZag afin que `-1`, `-2`, ... s’encodent sur 1 octet au lieu de 10 |
| Empreintes, champs de bits ou flottants IEEE de largeur fixe 32/64 bits | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Disposition petit-boutiste constante de 4 ou 8 octets (`WireType.Fixed32` / `WireType.Fixed64`) |
| Chaînes UTF-8, blocs d’octets, messages imbriqués ou champs répétés compactés | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Charge utile préfixée par sa longueur, bornée au décodage par `MAX_LENGTH_DELIM` |
| Décodage compatible vers l’avant avec champs inconnus | `cursor.skip(wire_type)` | Avance au-delà des numéros de champ non reconnus ; rejette les groupes proto2 dépréciés avec `UnsupportedGroup` |
| Fichiers de configuration lisibles par l’humain ou charges utiles JSON/Base64/hex | [`core.configuration`](/fr/docs/stdlib/configuration) / [`core.encoding`](/fr/docs/stdlib/encoding) | Privilégiez les codecs texte/configuration lorsque la lisibilité sans schéma prime sur la compacité filaire binaire |

## Organisation du module {#module-layout}

| Module | Exportations |
| --- | --- |
| `core.protobuf` | Réexportations à la racine : `WireType`, `Cursor` (alias de `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Module de définition de `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** et de toutes les fonctions d’encodage et de décodage. |
| `core.protobuf.error` | `ProtobufError` et `DecodeResult<T> is Result<T, ProtobufError>`. |

## Types filaires et étiquettes {#wire-types-and-tags}

`WireType` modélise les quatre types filaires protobuf actifs et rejette explicitement les étiquettes de groupe proto2 dépréciées (`3` et `4`) :

| Valeur filaire | Variante `WireType` | Types de champs protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, message imbriqué, champ répété compacté |
| `3`, `4` | *(rejeté)* | Début/fin de groupe proto2 déprécié — `WireType.from_u8` renvoie `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(rejeté)* | `WireType.from_u8` renvoie `ProtobufError.InvalidWireType(b)` |

Méthodes et assistants d’étiquettes :

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — calcule `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — émet `tag_value` sous forme de varint

Le numéro de champ `0` est réservé par la spécification protobuf ; `read_tag` le rejette avec `ProtobufError.InvalidFieldNumber(0)`.

## API d’encodeur {#encoder-api}

Tous les encodeurs ajoutent des octets en petit-boutiste à `out: &mut List<Byte>` :

| Fonction | Signature | Encodage filaire |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Varint non signé en base 128 (1–10 octets). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | ZigZag 32 bits + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | ZigZag 64 bits + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | Entier sur 4 octets en petit-boutiste. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | Entier sur 8 octets en petit-boutiste. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Motif binaire IEEE 754 `f32` via `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Motif binaire IEEE 754 `f64` via `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` ou `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Longueur en octets en varint + octets UTF-8 bruts. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Longueur en octets en varint + octets bruts. |

Des assistants purs de conversion ZigZag sont également exportés :

- `encode_zigzag_32(n: Int32) -> UInt32` et `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` et `decode_zigzag_64(n: UInt64) -> Int64`

## Fonctions de décodage sans état {#stateless-decoder-functions}

Chaque décodeur bas niveau prend `buf: &[Byte]` et un décalage en octets `pos: Int`, et renvoie `Result<(T, Int), ProtobufError>` avec la valeur décodée et la position de curseur mise à jour :

| Fonction | Signature | Validation |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Borné à 10 octets ; rejette les bits de débordement du 10e octet (`(b & 0x7F) > 1`) avec `ProtobufError.VarintOverflow` afin que les encodages non canoniques ne puissent pas aliaser des valeurs `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + décodage ZigZag 32 bits. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + décodage ZigZag 64 bits. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Lecture 4 octets en petit-boutiste ; `UnexpectedEof` s’il reste moins de 4 octets. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Lecture 8 octets en petit-boutiste ; `UnexpectedEof` s’il reste moins de 8 octets. |

:::note{title="Pas encore d’assistants read_float32 / read_float64"}
`core.protobuf.wire` fournit `write_float32` et `write_float64`, mais les lecteurs correspondants `read_float32` et `read_float64` ne sont pas encore fournis. Décodez les champs `float`/`double` IEEE 754 en lisant le motif binaire brut via `read_fixed32` ou `read_fixed64` (ou `Cursor.read_fixed32` / `Cursor.read_fixed64`) et en convertissant les bits dans le code appelant.
:::

## Lecteur en flux — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (réexporté dans `core.protobuf` sous le nom `Cursor`) possède une copie `buf: List<Byte>` et suit `pos: Int`. **`buf` et `pos` sont tous deux privés** — inspectez la progression du curseur via `position()` et `at_end()`, et lisez les tranches imbriquées via `read_length_delim_view()`.

```verum
// Défini dans core.protobuf.wire (les champs sont privés) :
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Copie `buf` dans une `List<Byte>` interne (`List.from_slice(buf)`) en démarrant à `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` lorsque `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Décalage courant en octets depuis le début du tampon. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Décode le varint d’étiquette, valide le type filaire, rejette le numéro de champ `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Lit un varint non signé 64 bits. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Lit un varint signé ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Lit un entier 4 ou 8 octets en petit-boutiste. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Lit un varint (`0` vaut `false`, non nul vaut `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Valide la longueur par rapport à `MAX_LENGTH_DELIM` et aux bornes du tampon, avance `pos` et renvoie les décalages `(start, len)` sans allouer de copie. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Lit une tranche délimitée par longueur et valide l’UTF-8 (`InvalidUtf8` sur octets invalides). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Lit une tranche délimitée par longueur dans une `List<Byte>` possédée. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Avance au-delà d’un champ du type filaire donné. |

### Plafond de sûreté pour entrées hostiles (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` vaut **`32 * 1024 * 1024`** (32 Mio) et doit être importé depuis `core.protobuf.wire` (il n’est pas réexporté à la racine de `core.protobuf`). `read_length_delim_view` protège contre les attaques par épuisement mémoire et par dépassement d’entier en trois couches :

1. Rejette les longueurs filaires dépassant `Int.MAX` (renvoie `LengthTooLarge` avec `declared: -1` et `limit: MAX_LENGTH_DELIM`).
2. Rejette les longueurs filaires dépassant `MAX_LENGTH_DELIM` avant toute allocation (renvoie `LengthTooLarge`).
3. Vérifie `pos + len` contre le rebouclage et les bornes du tampon (renvoie `InvalidLength`).

## Messages imbriqués et transfert de champs inconnus {#embedded-messages-and-unknown-field-forwarding}

Puisque les champs tampon et décalage de `ProtobufCursor` sont privés, conservez la tranche d’origine `wire: &[Byte]` aux côtés de `cursor` lors du décodage de messages imbriqués ou de la préservation octet pour octet de champs inconnus :

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Décode un message imbriqué délimité par longueur sans copier d’abord sa tranche.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Transfère un champ inconnu tel quel vers un tampon protobuf sortant.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Modèle d’erreurs {#error-model}

`ProtobufError` implémente `Display`, `Debug`, `PartialEq` et `Eq`, et `DecodeResult<T>` vaut `Result<T, ProtobufError>` :

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Variante | Charge utile | Quand elle est renvoyée |
| --- | --- | --- |
| `UnexpectedEof` | *(aucune)* | L’entrée s’est terminée en milieu d’étiquette, de varint ou de champ fixe. |
| `VarintOverflow` | *(aucune)* | Le varint a dépassé 10 octets ou portait des bits de poids fort invalides dans le 10e octet. |
| `InvalidWireType` | `(UInt8)` | Les 3 bits faibles de l’étiquette étaient hors de `{0, 1, 2, 3, 4, 5}` (précisément `6` ou `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | La charge utile délimitée par longueur dépasse les octets restants du tampon. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | La longueur déclarée dépasse `MAX_LENGTH_DELIM` (32 Mio) ou `Int.MAX`. |
| `InvalidUtf8` | *(aucune)* | `read_string` a rencontré des octets UTF-8 invalides. |
| `InvalidFieldNumber` | `(UInt64)` | L’étiquette a été décodée vers le numéro de champ réservé `0`. |
| `UnsupportedGroup` | *(aucune)* | Type filaire de groupe proto2 déprécié `3` ou `4`. |

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Réexportations à la racine uniquement. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — variantes de `ProtobufError`, matrice d’égalité, `Display` et `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, varints canoniques sur 10 octets, ZigZag, largeur fixe, `ProtobufCursor`, `MAX_LENGTH_DELIM` et `skip` sous l’interpréteur. |

## Voir aussi {#see-also}

- [`core.encoding`](/fr/docs/stdlib/encoding) — codecs JSON, Base64, hexadécimal et varint autonomes.
- [`core.net` / HTTP/2](/fr/docs/stdlib/http2) — cadrage HTTP/2 utilisé sous gRPC et Connect.
- [`core.compress`](/fr/docs/stdlib/compress) — compression de messages gzip et Zstd.

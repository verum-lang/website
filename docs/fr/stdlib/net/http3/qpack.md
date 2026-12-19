---
sidebar_position: 3
title: Compression d’en-têtes QPACK (RFC 9204)
description: "Tables statique et dynamique, encodage d’entiers préfixés, codec Huffman, instructions des flux encodeur/décodeur et sections de champs."
locale: "fr"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/fr/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK est la variante de HPACK adaptée à la livraison de flux hors ordre
de HTTP/3. Contrairement aux mises à jour de table dynamique intégrées au flux
de HPACK, QPACK isole les mutations de table sur des flux *encodeur* et
*décodeur* distincts afin que les sections de champs sur les flux de requête
puissent référencer la table sans créer de blocage en tête de file.

Modularité de `core.net.h3.qpack` :

| Module | Rôle |
|--------|------|
| `qpack.static_table` | RFC 9204 Annexe A — les 99 entrées statiques |
| `qpack.dynamic_table` | Table bornée en octets avec éviction du plus ancien en premier |
| `qpack.integer` | Codec d’entiers préfixés (§4.1.1) |
| `qpack.huffman` | Encodeur / décodeur Huffman (RFC 7541 Annexe B) |
| `qpack.encoder` | Émetteur de sections de champs |
| `qpack.decoder` | Analyseur de sections de champs + `QpackHeaderField` |
| `qpack.instructions` | Codes d’opération des flux encodeur + décodeur |
| `qpack.session` | Enveloppe reliant l’encodeur/décodeur à leurs flux |

## Entiers préfixés (§4.1.1) {#prefixed-integers-4-1-1}

Les entiers sont encodés avec un préfixe de longueur variable dans les bits
de poids faible du premier octet, suivi d’octets de continuation dont le bit de
poids fort est positionné :

```
if value < 2^N - 1:
    emit [opcode | value]           ← préfixe sur N bits + opcode
else:
    emit [opcode | (2^N - 1)]       ← dépassement du masque
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← bit de continuation positionné
        remaining /= 128
    emit [remaining]                ← octet final, bit de poids fort à 0
```

Exemples (préfixe sur 5 bits avec opcode 0x00) :

| Valeur | Fil |
|------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (plafond en ligne puis continuation à 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (avec opcode 0xC0, préfixe sur 5 bits) |

Voir [`qpack_integer_kat`](#references).

## Table statique (§3.2.2) {#static-table-3-2-2}

99 entrées fixées lors de la spécification. Lignes clés :

| Index | Nom | Valeur |
|------:|-----|--------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Utilisez `core.net.h3.qpack.static_table.get(index)` pour lire une entrée. Le
décodeur de champs renvoie le nom et la valeur indexés dans l’ordre. Un champ
indexé statique avec l’index 99 renvoie `QpackDecodeError.InvalidIndex(99)`. Un
champ indexé dynamique dans le décodeur de section de champs renvoie
`DynamicTableNotSupported`. Utilisez une session pour décoder les sections qui
font référence à des entrées dynamiques.

## Table dynamique (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` fixe la limite supérieure en octets. La table
démarre avec une capacité nulle. `set_capacity` rejette les valeurs dépassant la
limite avec `DynamicTableError.CapacityExceedsSettings`. Chaque entrée coûte les
longueurs en octets UTF-8 de son nom et de sa valeur plus 32 octets. L’éviction
commence par l’entrée la plus ancienne et s’arrête sur une entrée qui possède
encore des références.

`insert` et `duplicate` renvoient des indices `UInt64` absolus.
`get_by_absolute` renvoie un `Maybe<DynEntry>`. Les sections de champs utilisent
des indices relatifs à la base de la section, y compris des indices post-base
pour les entrées plus récentes.

Voir [`qpack_dynamic_table`](#references).

## Instructions du flux encodeur (§4.3.1) {#encoder-stream-instructions-4-3-1}

Taxonomie des codes d’opération (bits de poids fort du premier octet) :

| Opcode | Instruction | Largeur de préfixe |
|:------:|-------------|:------------------:|
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T`  | Insert with Name Reference (T = indicateur statique) | 6 bits |
| `01H` | Insert with Literal Name (H = indicateur Huffman) | 5 bits |
| `000` | Duplicate (référence une entrée existante) | 5 bits |

Disposition des octets d’opcode :

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → statique, T=0 → dynamique)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Voir [`qpack_instructions_kat`](#references).

## Instructions du flux décodeur (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Instruction | Largeur de préfixe |
|:------:|-------------|:------------------:|
| `1`    | Section Acknowledgement | 7 bits |
| `01`   | Stream Cancellation | 6 bits |
| `00`   | Insert Count Increment | 6 bits |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Sections de champs (§4.5) {#field-sections-4-5}

Une section de champs constitue la charge utile d’une trame `HEADERS` ou
`PUSH_PROMISE`. Préfixe :

```
[Encoded Required Insert Count (préfixe 8 bits, varint)]
[Sign-bit + Delta Base (préfixe 7 bits, varint)]
[field lines...]
```

Une section uniquement statique commence par `0x00 0x00`. Les bits de poids fort
de l’octet suivant identifient la représentation. `T` sélectionne la table
statique lorsqu’il est positionné, `N` marque un champ qui ne doit jamais être
indexé et `H` indique un nom encodé en Huffman.

| Opcode | Ligne de champ | Préfixe |
|:------:|----------------|:-------:|
| `1T` | Indexée | 6 bits |
| `01NT` | Littérale avec référence de nom | 4 bits |
| `001NH` | Littérale avec nom littéral | 3 bits |
| `0001` | Indexée, post-base | 4 bits |
| `0000N` | Littérale avec référence de nom post-base | 3 bits |

Exemple — `:method: GET` (index statique 17) :

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — ligne de champ indexée, statique
```

Exemple — ligne de requête à trois champs pour `GET https://example.com/` :

```
[0x00 0x00]
[0xD1]             ← :method GET (statique 17)
[0xD7]             ← :scheme https (statique 23)
[0xC1]             ← :path / (statique 1)
```

Voir [`qpack_field_section_kat`](#references).

## Codec Huffman (RFC 7541 Annexe B) {#huffman-codec-rfc-7541-appendix-b}

QPACK réutilise la table Huffman de HPACK. Les chaînes contenues dans les
lignes de champs portent un bit de tête indiquant l’encodage Huffman ou
littéral :

```
[H x x x x x x x]   ← H = indicateur Huffman, préfixe 7 bits pour la longueur
[encoded bytes...]
```

L’encodeur choisit Huffman si et seulement si la longueur encodée est
strictement inférieure à la longueur brute en octets. Voir
[`qpack_huffman_roundtrip`](#references) et [`rfc9204_qpack_huffman`](#references).

Le décodeur public accepte de zéro à sept bits à 1 en queue issus du préfixe
EOS. Il rejette un code EOS complet dans l’entrée, un remplissage plus long et
les mots de code incomplets. Avec le livre de codes de la RFC, `www.example.com`
utilise 89 bits utiles et occupe 12 octets. L’interpréteur effectue également
l’aller-retour sur l’alphabet complet de 256 octets. La compilation native sur
macOS s’arrête actuellement lors de l’abaissement du tableau de travail de
taille fixe du décodeur.

## Surface d’API {#api-surface}

Utilisez `core.net.h3.qpack.encode_field_section` et `decode_field_section`
pour les sections sans état avec `QpackHeaderField`. Pour les valeurs HTTP/2
`HeaderField`, `core.net.http3.qpack` expose `QpackEncoder` et `QpackDecoder`.
Chaque instance possède un état de session mutable. Construisez les deux avec la
capacité de table et la limite de flux bloqués convenues.

1. Appelez `encode` sur un encodeur mutable. Il ajoute une section de champs et
   d’éventuelles mises à jour du flux encodeur dans des tampons de sortie
   distincts.
2. Fournissez les mises à jour ordonnées à `feed_encoder_stream`. Un appel peut
   fournir une partie d’une instruction. Appelez `decode` sur un décodeur mutable
   avec l’ID de flux et la section de champs complète.
3. En cas de `DecodeOutput.Blocked`, conservez l’entrée et réessayez sur le même
   flux après l’arrivée de nouvelles mises à jour. Si vous abandonnez le flux,
   appelez `cancel_stream`. Le dépassement de la limite négociée renvoie
   `BlockedStreamLimitExceeded`.
4. Envoyez les octets de `take_decoder_stream` vers `feed_decoder_stream` chez
   le pair. Les retours incluent les acquittements, les incréments du compteur
   d’insertion et les annulations qui libèrent les références en cours.

## Références {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`

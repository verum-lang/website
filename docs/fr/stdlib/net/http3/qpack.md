---
sidebar_position: 3
title: "Compression d’en-têtes QPACK (RFC 9204)"
description: "Tables statique et dynamique, encodage d’entiers préfixés, codec Huffman, instructions des flux encodeur et décodeur et API de sections de champs."
status: partial
status_detail: "Les adaptateurs de session core.net.http3.qpack sont stables dans core-tests/net/http3/qpack, et les suites granulaires core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} disposent d’une couverture partielle sous l’interpréteur ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/fr/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK adapte HPACK aux flux QUIC hors ordre de HTTP/3. Au lieu de modifier la table dynamique en ligne à l’intérieur des blocs d’en-têtes de requête, QPACK isole les mises à jour de table sur des flux unidirectionnels dédiés *encodeur* et *décodeur* afin d’éviter le blocage en tête de file entre requêtes indépendantes.

## Démarrage rapide {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Rechercher une entrée statique canonique de l’Annexe A de la RFC 9204 (:method: GET = indice 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Encoder et décoder une section de champs QPACK sans état (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Organisation des sous-modules (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Module | Rôle |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Annexe A — 99 entrées statiques (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Table dynamique bornée en octets avec éviction du plus ancien en premier suivie par référence |
| `core.net.h3.qpack.integer` | Codec d’entiers préfixés (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Encodeur et décodeur Huffman canonique RFC 7541 Annexe B |
| `core.net.h3.qpack.encoder` | Encodeur de sections de champs sans état (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Décodeur de sections de champs et `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Codecs d’instructions des flux encodeur et décodeur |
| `core.net.h3.qpack.session` | `QpackSession` à état coordonnant l’encodage dynamique (`encode_stream`) et les deux flux de contrôle |

## Entiers préfixés (§4.1.1) {#prefixed-integers-4-1-1}

Les entiers s’empaquettent dans les `N` bits de poids faible d’un octet d’opcode, débordant sur des octets de continuation de 7 bits (bit de poids fort positionné) lorsque `value >= 2^N - 1` :

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Exemples avec un préfixe sur 5 bits :

| Valeur | Octets sur le fil |
| ---: | --- |
| `10` | `0x0A` (opcode `0x00`) |
| `31` | `0x1F 0x00` (maximum en ligne + continuation nulle) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (opcode `0xC0`) |

## Tables statique et dynamique (§3.2) {#static-and-dynamic-tables-3-2}

### Table statique (`static_table`) {#static-table-statictable}

99 entrées immuables (`0..=98`), dont `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) et `user-agent` (`95`).

Utilisez `core.net.h3.qpack.static_table.get(index)` pour lire une entrée. Un champ indexé statique d’indice `>= 99` renvoie `QpackDecodeError.InvalidIndex(index)`. Passer un champ indexé dynamique au `decode_field_section` sans état renvoie `DynamicTableNotSupported` ; utilisez `QpackSession` ou `core.net.http3.qpack.QpackDecoder` pour les références dynamiques.

### Table dynamique (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` fixe le plafond en octets et démarre avec une capacité active de `0`. `set_capacity` rejette les valeurs supérieures à `max_capacity` avec `DynamicTableError.CapacityExceedsSettings`. Chaque entrée coûte `name.len() + value.len() + 32` octets. L’éviction supprime d’abord l’entrée non référencée la plus ancienne et refuse d’évincer les entrées portant des références de flux actives. `insert` et `duplicate` renvoient `Result<UInt64, DynamicTableError>` portant l’indice absolu attribué, consulté via `get_by_absolute`.

## Instructions des flux encodeur et décodeur (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Flux encodeur (§4.3.1) {#encoder-stream-4-3-1}

| Bits de poids fort | Instruction | Largeur de préfixe |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T` | Insert with Name Reference (`T=1` statique, `T=0` dynamique) | 6 bits |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 bits |
| `000` | Duplicate existing dynamic entry | 5 bits |

### Flux décodeur (§4.3.2) {#decoder-stream-4-3-2}

| Bits de poids fort | Instruction | Largeur de préfixe |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 bits |
| `01` | Stream Cancellation (`stream_id`) | 6 bits |
| `00` | Insert Count Increment (`delta`) | 6 bits |

## Sections de champs (§4.5) {#field-sections-4-5}

Chaque charge utile `HEADERS` ou `PUSH_PROMISE` commence par un préfixe à 2 champs :

```text
[Encoded Required Insert Count (préfixe 8 bits)]
[Bit de signe + Delta Base (préfixe 7 bits)]
[lignes de champs...]
```

Un bloc purement statique commence par `0x00 0x00`. Opcodes de ligne de champ (`T` = statique, `N` = jamais indexé, `H` = Huffman) :

| Bits de poids fort | Représentation de ligne de champ | Préfixe |
| :---: | --- | :---: |
| `1T` | Ligne de champ indexée | 6 bits |
| `01NT` | Ligne de champ littérale avec référence de nom | 4 bits |
| `001NH` | Ligne de champ littérale avec nom littéral | 3 bits |
| `0001` | Ligne de champ indexée, post-base | 4 bits |
| `0000N` | Ligne de champ littérale avec référence de nom post-base | 3 bits |

Par exemple, les pseudo-en-têtes statiques de `GET https://example.com/` s’encodent en `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Codec Huffman (RFC 7541 Annexe B) {#huffman-codec-rfc-7541-appendix-b}

Les valeurs littérales de chaîne portent un drapeau `H` initial et une longueur en octets préfixée sur 7 bits (les noms littéraux utilisent un préfixe de longueur sur 3 bits dans les lignes de champ `001NHxxx` et un préfixe sur 5 bits dans les instructions encodeur `01Hxxxxx` `InsertWithLiteralName`). L’encodeur ne sélectionne l’encodage Huffman que lorsqu’il est strictement plus court que les octets bruts. Le décodeur accepte 0 à 7 bits `1` de bourrage EOS en queue et rejette les codes EOS complets, un bourrage plus long que 7 bits ou les mots de code tronqués.

:::note{title="Remarque sur la compilation native macOS"}
L’interpréteur effectue l’aller-retour sur tout l’alphabet Huffman de 256 octets. La compilation AOT native macOS s’arrête actuellement lors de l’abaissement du tableau de travail de taille fixe du décodeur.
:::

## API de session à état (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Utilisez `core.net.h3.qpack.{encode_field_section, decode_field_section}` pour les sections sans état sur `QpackHeaderField`. Pour la compression dynamique à état sur des valeurs HTTP/2 `HeaderField`, construisez `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` avec la capacité de table et la limite de flux bloqués négociées :

1. Appelez `encode` sur un `QpackEncoder` mutable, en ajoutant la section de champs et les éventuelles instructions du flux encodeur dans des tampons de sortie séparés.
2. Alimentez `QpackDecoder.feed_encoder_stream` avec les octets ordonnés du flux encodeur (les instructions partielles sont mises en tampon entre les appels), puis appelez `decode` avec `stream_id` et la section de champs complète.
3. Sur `DecodeOutput.Blocked`, conservez la section encodée et réessayez après l’arrivée de nouvelles mises à jour de l’encodeur, ou appelez `cancel_stream` lors de l’abandon du flux. Dépasser la limite négociée de flux bloqués renvoie `BlockedStreamLimitExceeded`.
4. Videz le retour du décodeur avec `take_decoder_stream` et transmettez-le au `feed_decoder_stream` du pair afin que les références en attente dans la table dynamique puissent être libérées.

## Voir aussi {#see-also}

- [Aperçu de `core.net.h3`](/fr/docs/stdlib/net/http3/) — carte des modules et table de conformité.
- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` et préfixes de flux QPACK.
- [`core.net.http2`](/fr/docs/stdlib/http2) — HPACK partageant la table Huffman RFC 7541.

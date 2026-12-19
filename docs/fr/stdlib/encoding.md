---
title: Encodage
description: Encodage et sérialisation de données (JSON, CBOR, MessagePack, Base64/sous-ensemble couvert, hex, PEM, JCS, JSON Pointer, varint, DER)
status: regression-only
locale: "fr"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/fr/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Couche 4.7 — Encodage et sérialisation de données**

Encodeurs et décodeurs en pur Verum pour tous les formats réseau dont le
code de production a couramment besoin. Le module couvre les encodages
textuels (JSON, Base64/32/58, hex, PEM), les formats réseau binaires
(CBOR, MessagePack, DER, varint), ainsi que les sous-formats
« canoniques » et « pointeurs » essentiels à l'interopérabilité qui
s'appuient dessus.

## Sous-modules {#submodules}

| Sous-module | Rôle | Référence |
|-------------|------|-----------|
| `encoding.json` | Analyse JSON vers `JsonValue` et sérialisation | RFC 8259 |
| `encoding.value` | Conversion entre JSON et le type partagé `Value` | `core.encoding.value` |
| `encoding.jcs` | Schéma de canonisation JSON (déterministe pour la signature) | RFC 8785 |
| `encoding.json_pointer` | Syntaxe de chemin pour rechercher une sous-valeur JSON | RFC 6901 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Encodeur/décodeur binaire MessagePack | spec.md |
| `encoding.base64` | Base64 (+ variante sûre pour les URL) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (insensible à la casse, validation des bits finaux) | RFC 4648 §6 |
| `encoding.base58` | Base58 de style Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Encodeur hexadécimal en minuscules + décodeur | RFC 4648 §8 |
| `encoding.pem` | Enveloppe textuelle PEM pour les blobs DER | RFC 7468 |
| `encoding.varint` | Varints de 1 à 9 octets de style SQLite | sqlite.org |
| `encoding.der` | Règles de codage distinctives ASN.1 (DER) | X.690 |

Deux encodages varint apparentés vivent dans la bibliothèque standard à
côté des formats réseau qui en ont besoin et ne sont pas dupliqués ici :
**LEB128** se trouve dans `core.protobuf.wire` (style Protocol Buffers,
petit-boutiste) et **QUIC varint** se trouve dans `core.net.http3.frame`
(préfixé par longueur sur 1/2/4/8 octets, RFC 9000 §16).

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` implémente `PartialEq`. Les tableaux se comparent élément par
élément dans l'ordre. Les objets comparent leurs clés et les valeurs
correspondantes, indépendamment de l'ordre d'insertion. Les chaînes se
comparent selon leur contenu Unicode. L'opération `test` de JSON Patch
utilise la même comparaison. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` et `JsonFloat` sont égaux lorsqu'ils représentent le même nombre.
Par exemple, l'entier `9007199254740993` diffère de la valeur binary64
`9007199254740992.0`. Une valeur `JsonFloat(Float.nan())` construite
directement est différente d'elle-même, y compris à l'intérieur d'un
tableau ou d'un objet. Le code générique qui compare des valeurs JSON peut
exiger `PartialEq`.

`parse` lit un document complet et rejette le contenu résiduel, les
commentaires, les virgules finales et les chaînes entre apostrophes
simples. Les clés d'objet répétées conservent la dernière valeur. `decode`
est un alias de `parse` ; `encode` est un alias de `stringify`.

`parse_strict` ajoute une limite d'octets fournie par l'appelant et rejette
les clés décodées répétées avec `DuplicateKey`, y compris des graphies
telles que `"name"` et `"\u006eame"` dans le même objet. Cette règle
s'applique aux objets imbriqués ; une même clé dans des objets distincts
est autorisée. La limite compte la totalité de la source UTF-8, espaces et
séquences d'échappement inclus, avant de construire les chaînes ou
conteneurs JSON. Un document trop volumineux renvoie `DocumentTooLarge` ;
une limite négative renvoie `InvalidLimit`. Une limite nulle n'admet aucun
document non vide.

Les deux analyseurs de document complet conservent les limites
d'imbrication, de chaînes et de collections de l'analyseur. `parse_value`
lit une valeur et autorise du contenu résiduel, mais ne renvoie ni
l'entrée restante ni un décalage. Ce n'est pas un analyseur événementiel
incrémental.

L'analyse construit un arbre de valeurs possédé. Les chaînes utilisent un
stockage `Text` ; les tableaux et objets utilisent `List` et `Map`.
L'analyseur ne fournit aucune garantie de zéro allocation. Son résultat est
toujours `JsonValue` : une annotation d'enregistrement ou
`@derive(Deserialize)` ne modifie pas le type de retour de l'analyseur.
Voir le [livre de recettes JSON](/fr/docs/cookbook/json) pour la
validation explicite des champs.

`decode_bytes` construit le texte avec `Text.from_utf8_lossy` avant
d'appeler `parse`. Lorsqu'un UTF-8 invalide doit être rejeté, validez les
octets avec `Text.from_utf8` et traitez cette erreur avant d'appeler
`parse_strict`.

`stringify` produit une sortie compacte dans un `Text` ; `stringify_pretty`
utilise une indentation fixe de deux espaces. Aucun des deux n'accepte de
puits d'écriture (writer sink) ni d'options de formatage. Les membres
d'objet suivent l'ordre d'itération de la table associative, sans tri
canonique des clés. Vérifiez la finitude des valeurs en virgule flottante
avant la sérialisation ; le sérialiseur renvoie `Text`, sans résultat
d'erreur de validation.

`JsonError` expose `kind`, `message`, `line`, `column` et `byte_offset`.
Les numéros de ligne et de colonne de l'analyseur commencent à un. Une
colonne compte les octets UTF-8 depuis le début de sa ligne. Le décalage en
octets commence à zéro depuis le début de l'entrée complète. Un diagnostic
de clé dupliquée pointe vers le guillemet ouvrant de la clé répétée. Une
erreur en fin d'entrée peut avoir un décalage égal à la longueur de
l'entrée.

Les appelants peuvent construire et mettre à jour ces enregistrements de
diagnostic. La validation applicative des champs peut utiliser des
diagnostics distincts pour ses propres règles. Les signatures publiques et
le comportement de l'analyseur sont définis dans
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` convertit les objets JSON en entrées `VMap` dans l'ordre
d'itération de la table source. Les objets et tableaux imbriqués conservent
leur contenu. `to_json(&value)` renvoie un `Result` et signale une erreur
de conversion pour les octets, UUID, valeurs `decimal128`, horodatages et
valeurs d'extension.

Si une `VMap` répète un nom d'objet, `to_json` renvoie
`CeDuplicateMapKey(name)`. La fonction `encode_value` de JSONB transporte
cette erreur dans `JbeBadValue`. `to_json_lossy` conserve la dernière
valeur pour chaque nom répété. `to_json_lossy(&value)` représente les
horodatages en millisecondes entières. Elle écrit les données binaires en
hexadécimal minuscule avec le préfixe `bytes:`, `uuid:`, `decimal:` ou
`ext(tag):`. Par exemple, les octets `[0_u8, 15_u8, 160_u8, 255_u8]`
produisent la chaîne JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 alphabet sûr pour les URL
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

L'encodeur par défaut émet un remplissage par `=`. La variante sûre pour
les URL utilise `-_` au lieu de `+/` et omet le remplissage (adaptée au
web).

### Canonicité {#canonicality}

Les deux décodeurs appliquent la règle des bits finaux de la RFC 4648
§3.5 : les bits de poids faible inutilisés du dernier caractère doivent
être nuls. Tous deux rejettent également les formes de remplissage non
canoniques — le fait que plusieurs entrées distinctes se décodent en les
mêmes octets constitue une surface de malléabilité pour les vérifications
d'égalité de JWT / jetons de capacité ; les décodeurs traitent donc un
remplissage non canonique comme `Base64Error.InvalidPadding` :

| `n % 4` | `decode` standard | `decode_url` sûr pour les URL |
|---------|-------------------|-------------------------------|
| 0 | accepté (bloc complet) | accepté |
| 1 | `InvalidLength` | `InvalidLength` (queue pendante) |
| 2 | exige `==` (`AABB==`) ; rejette `AA` | accepte `AA` (sans remplissage) **ou** `AA==` ; rejette `AA=` (forme intermédiaire) |
| 3 | exige `=` (`AAA=`) ; rejette `AAA` | accepte `AAA` (sans remplissage) **ou** `AAA=` ; rejette `AAA==` |

Une entrée sûre pour les URL qui mélange les formes (par ex. `AA`, `AA=`,
`AA==` qui se décodent toutes vers le même octet) est désormais rejetée
avec `InvalidPadding` dès qu'un remplissage est présent — avant correction,
le décodeur sûr pour les URL acceptait les trois.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // minuscules
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Décodeur insensible à la casse, encodeur en minuscules (conforme à la RFC
4648 §8).

## `varint` — style SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Forme grand-boutiste sur 1 à 9 octets utilisée partout dans le format de
fichier SQLite (voir
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
sous « Varint »). Les octets 1 à 8 portent 7 bits de données + 1 bit de
continuation dans le bit de poids fort (MSB) ; l'octet 9 (s'il est
présent) contient les 8 bits restants sans bit de continuation. Toute la
plage `i64` signée est couverte — les valeurs négatives utilisent la forme
à 9 octets car leur bit de poids fort est toujours à 1, contrairement à
LEB128 qui applique d'abord un codage zig-zag.

Erreurs (`VarintErrorKind`) :

| Variante | Condition |
|----------|-----------|
| `Truncated` | Le tampon d'entrée se termine au milieu d'un varint ou avant l'octet 9 |
| `Overflow` | Réservée pour de futures extensions ; aucune entrée `i64` ne la déclenche |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` exige des noms de membres JSON uniques. Une clé répétée
est rejetée même lorsqu'une des graphies utilise une séquence
d'échappement Unicode. Les objets canoniques trient leurs noms de membres
par unités de code UTF-16, y compris pour les objets imbriqués.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

La sérialisation JSON déterministe requise par les flux de signature — une
sortie identique au niveau des octets quel que soit l'ordre d'insertion des
clés dans la table associative, afin que le signataire et le vérificateur
produisent exactement la même entrée.

| Règle | § | Effet |
| ----- | --- | ----- |
| Clés triées par unité de code UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Aucun espace blanc | 3.2.4 | forme compacte |
| Les flottants à valeur entière se réduisent | 3.2.2.1 | `1.0` → `1` |
| Échappements de chaînes minimaux | 3.2.1 | uniquement `"`, `\`, U+0000..U+001F |

Utilisé par JWS-on-JSON, les justificatifs vérifiables du W3C (Verifiable
Credentials), les DID, les événements de salon Matrix et les manifestes de
compilation signés.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Les caractères des plans astraux (U+10000+) sont décodés en paires de
substitution UTF-16 avant la comparaison afin que l'ordre de tri
corresponde à la forme `JSON.stringify(sorted)` utilisée par les autres
implémentations JCS. Les valeurs `NaN` / ±Inf renvoient
`UnsupportedValue` — JSON ne peut pas les représenter.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Syntaxe de chemin pour référencer une sous-valeur spécifique à l'intérieur
d'un document JSON. C'est la brique de base derrière JSON Patch (RFC 6902),
OpenAPI `$ref`, le parcours de schémas JSON et les transformations
opérationnelles CRDT.

| Jeton | Exemple | Signification |
| ----- | ------- | ------------- |
| `""` | racine | document entier |
| `"/foo"` | `document["foo"]` | propriété par nom |
| `"/foo/0"` | `document["foo"][0]` | indice de tableau |
| `"/a~1b"` | `document["a/b"]` | `/` échappé |
| `"/m~0n"` | `document["m~n"]` | `~` échappé |

API constructeur pour une construction programmatique :

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` renvoie `Maybe.Some(Int)` pour l'un ou l'autre des
types majeurs d'entiers CBOR lorsque la valeur décodée tient dans `Int`.
Les autres types de valeurs et les entiers hors plage renvoient
`Maybe.None`. Une charge utile d'entier négatif égale à zéro représente
−1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Format binaire auto-descriptif compact utilisé par COSE (RFC 9052), CWT
(RFC 8392), l'attestation WebAuthn, les charges utiles IoT / CoAP et
l'en-tête du cache disque de la propre bibliothèque standard de Verum.

Couverture des types : entiers non signés/négatifs, chaînes d'octets,
chaînes de texte, tableaux, tables associatives, valeurs étiquetées,
bool/null/undefined, flottants demi/simple/double précision. Le décodeur
accepte les formes à longueur définie et indéfinie ; l'encodeur n'émet que
des formes définies (selon la recommandation du §4.1). Les charges utiles
f16/f32 sont élargies en f64 par conversion manuelle exacte au bit près —
aucune dépendance à une intrinsèque de conversion flottante.

Une chaîne de texte mal formée renvoie `CborError.InvalidUtf8`. Chaque
morceau d'une chaîne de texte de longueur indéfinie doit contenir des
scalaires Unicode complets. Le découpage des octets d'un même scalaire
entre deux morceaux renvoie également cette erreur.

`encode_canonical` trie les clés de table associative selon l'ordre
lexicographique des octets encodés pour une signature déterministe (la
forme requise par COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Alternative binaire à JSON utilisée par Redis RESP3, l'adaptateur MySQL de
Pinterest, PyPy et les bibliothèques msgpack Erlang / Ruby / Python.
Couverture complète des types : nil / bool / int (plage u64 / i64 avec
encodage dans le plus petit conteneur) / float32 / float64 / str / bin /
array / map / ext. L'encodeur sélectionne automatiquement la forme réseau
la plus compacte pour chaque valeur ; le décodeur gère toutes les
variantes fixes et de longueur 8/16/32.

L'imbrication est bornée à `MAX_MSGPACK_NESTING = 128` ; les entrées
pathologiques renvoient `NestingTooDeep` au lieu de faire déborder la
pile. Les octets résiduels après une valeur complète renvoient
`TrailingBytes` — aucune analyse partielle silencieuse.

Le décodage d'une charge utile de chaîne mal formée renvoie
`MsgPackError.InvalidUtf8`. Les charges utiles binaires préservent des
octets arbitraires, y compris 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 alphabet standard
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 alphabet ExtendedHex
};
```

Alphabet standard `A-Z` + `2-7`, insensible à la casse au décodage, complété
par `=` jusqu'à un multiple de 8 caractères. Alphabet ExtendedHex `0-9` +
`A-V` (utilisé par les noms de propriétaires hachés NSEC3 — préserve
l'ordre de tri avec les octets sous-jacents).

### Canonicité {#canonicality-1}

Validation des bits finaux : les bits de poids faible inutilisés du dernier
quintet DOIVENT être nuls (non nuls → `TrailingBits`). En plus de cela, les
décodeurs rejettent les nombres de caractères de remplissage non
canoniques. La RFC 4648 §6 fixe `pad ∈ {0, 1, 3, 4, 6}` (encodant 5 / 4 /
3 / 2 / 1 octets) ; d'autres nombres permettraient à un attaquant de forger
plusieurs encodages distincts du même secret TOTP ou de la même adresse
onion en basculant les caractères réels inutilisés. Les décodeurs
signalent ces cas comme `Base32Error.InvalidLength(pad)` :

| pad | Valide | Octets encodés |
|-----|--------|----------------|
| 0 | oui | 5 (bloc complet) |
| 1 | oui | 4 |
| 2 | **non** | non canonique |
| 3 | oui | 3 |
| 4 | oui | 2 |
| 5 | **non** | non canonique |
| 6 | oui | 1 |
| 7, 8 | **non** | non canonique |

`decode_no_pad` / `decode_hex_no_pad` acceptent des entrées de style code
QR qui omettent le remplissage — utilisées pour le partage de secrets TOTP
(Google Authenticator). Le remplissage synthétisé retombe toujours dans
l'ensemble canonique, donc le même contrôle s'applique.

## `base58` — style Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alphabet `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` (omet
`0`, `O`, `I`, `l` pour éviter toute confusion humaine lors du
copier-coller). Les octets de préfixe nuls correspondent à des `1` en tête
(la règle classique de Bitcoin). `encode_check` / `decode_check` ajoutent
un suffixe double-SHA256 de 4 octets — une inversion d'un seul caractère a
une probabilité de 2^-32 d'être acceptée.

Utilisé par les adresses Bitcoin héritées (P2PKH / P2SH), les clés
publiques Solana, Stellar StrKey, les CID IPFS v0 et les sous-adresses
Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` encode et décode des blocs étiquetés. Chaque
`PemBlock` expose son étiquette et ses octets décodés. `encode_block` et
`encode_bundle` découpent le Base64 à 64 caractères.

`decode_all` valide l'ensemble et renvoie chaque bloc dans l'ordre
d'entrée. `decode_one` valide également l'ensemble et renvoie son premier
bloc. Pour des lectures incrémentales, créez un `PemReader` avec
`PemReader.new(&text)`. Chaque appel à `next_block()` renvoie un bloc, la
fin de l'entrée ou une `PemError`. Le lecteur ignore le texte de préambule
et vérifie la correspondance des étiquettes, les données Base64 et les
limites de taille au fur et à mesure de la lecture de chaque bloc.

## `der` {#der}

`DerReader.peek_tag()` renvoie la prochaine étiquette ASN.1 tout en
préservant le curseur. `read_tag_length()` renvoie l'étiquette et la
longueur de la charge utile et avance jusqu'au premier octet de la charge
utile. Un littéral `Tag` possède trois champs publics. `class_` contient un
`TagClass`, `constructed` est le bit de construction et `number` est le numéro d'étiquette `UInt32` décodé.

`DerReader.new(input)` copie la tranche d'entrée dans une liste d'octets
possédée. Utilisez `position()` pour observer le décalage d'octet actuel du
lecteur. Un analyseur d'un autre module peut construire un enregistrement
`DerError` avec `kind`, `position` et `message`, et lire ces champs
lorsqu'un décodeur renvoie une erreur.

`read_utc_time()` et `read_generalized_time()` vérifient la date
grégorienne, l'heure du jour et le marqueur UTC final. Un `DerTime`
analysé expose `unix_seconds()`. Les années UTCTime de 50 à 99 désignent
1950–1999, et les années 00 à 49 désignent 2000–2049. Les dates antérieures
à 1970 produisent des horodatages Unix négatifs. Les appelants X.509 peuvent
utiliser `CertValidity.unix_bounds()` pour lire les deux bornes inclusives.

`DerReader.skip_element()` consomme une étiquette, une longueur et une
charge utile complètes. Un élément tronqué renvoie une `DerError`. Un
`BitString` décodé dispose d'une méthode `into_parts()` qui renvoie ses
octets et le nombre de bits inutilisés dans le dernier octet.

## Exemple — aller-retour JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Exemple — encodage de jeton bearer {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```

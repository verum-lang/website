---
sidebar_position: 35
title: "core.compress — codecs de compression"
description: "Codecs Gzip, DEFLATE brut, zlib, Brotli, Zstd (avec dictionnaires) et LZ4 en pur Verum avec décodage borné, protection contre les bombes de décompression et répartition d'algorithme à l'exécution."
status: partial
status_detail: "Les tests de conformité dans l’interpréteur passent pour mod_gzip, mod_lz4, mod_brotli et mod_zstd (stable) et couvrent la surface de répartition de premier niveau Algorithm et CompressError dans core-tests/compress/mod (partial) ; la parité AOT native complète reste suivie."
locale: "fr"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/fr/docs/stdlib/compress"
---

# `core.compress` — Codecs de compression {#core-compress-compression-codecs}

`core.compress` fournit des encodeurs directs et des décodeurs bornés en pur
Verum à l’**Anneau 5 (domaine)** couvrant **Gzip** (RFC 1952), **DEFLATE brut**
(RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard** (RFC 8878,
incluant les dictionnaires bruts et entraînés), **LZ4** (avec trames et blocs
bruts) et **Identity** (passage direct sans opération).

Chaque décodeur impose un plafond positif explicite `max_output_bytes` pour
stopper les bombes de décompression et prépare les octets décodés de façon
transactionnelle afin que toute erreur laisse intact le tampon de destination
de l’appelant.

## Choisir un codec de compression {#choosing-a-compression-codec}

| Codec / API | Module | Idéal pour | Notes |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Stockage polyvalent, RPC et petites charges utiles répétées | Taux de compression et vitesse élevés ; prend en charge les dictionnaires bruts et entraînés (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Caches ultra-rapides, trames WAL et pipelines temps réel | Encadré (`encode`/`decode` avec XXH32) ou blocs bruts (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Ressources HTTP/web statiques (`Content-Encoding: br`) | Meilleur taux de compression pour texte/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | HTTP historique (`gzip`), archives `.tar.gz` et interopérabilité universelle | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 et DEFLATE brut RFC 1951 |
| **Répartition dynamique** | `core.compress.Algorithm` | Négocier les en-têtes `Content-Encoding` à l’exécution | `Algorithm.from_content_encoding` + `encode`/`decode` de premier niveau (y compris `Identity`) |

## Démarrage rapide {#quick-start}

### Décoder un membre gzip {#decode-a-gzip-member}

Ce programme complet décode un membre gzip fixe et vérifie la sortie (à
exécuter avec `verum run --tier interpret`) :

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Un membre gzip complet contenant les octets UTF-8 de "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Répartition `Content-Encoding` à l’exécution et dictionnaires Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Trames LZ4 vs blocs bruts {#lz4-frames-vs-raw-blocks}

Utilisez `Lz4.encode` / `Lz4.decode` pour les flux encadrés auto-descriptifs
avec sommes de contrôle XXH32 de bloc et de contenu, ou `Lz4.encode_raw` /
`Lz4.decode_raw` lorsqu’un conteneur englobant fournit déjà l’encadrement et les
vérifications d’intégrité :

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Choisir un codec {#choosing-a-codec}

| Codec | Contrôle d’intégrité | Dictionnaires | Cas d’usage typiques |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (plus CRC-16 d’en-tête optionnel) | Non | `Content-Encoding: gzip` HTTP, archives `.tar.gz`, interopérabilité avec l’outillage portable. |
| `Deflate` | Aucun | Non | Flux RFC 1951 bruts dans des conteneurs supérieurs (WebSocket permessage-deflate, zip). |
| `Zlib` | Adler-32 | Rejetés (`DictionaryMismatch`) | Flux `IDAT` PNG et charges utiles encadrées RFC 1950. |
| `Brotli` | Validation de train de bits | Dictionnaire statique RFC 7932 intégré | `Content-Encoding: br` HTTP pour ressources HTML, CSS, JavaScript et JSON. |
| `Zstd` | XXH64 optionnel (vérifié au décodage) | Préfixe d’historique brut ou dictionnaire RFC 8878 entraîné | Paquets `.tar.zst`, charges RPC, pages de bases de données, dictionnaires pour petits messages. |
| `Lz4` | XXH32 (mode trames) / Aucun (mode brut) | Rejetés (`DictionaryMismatch`) | Pipelines sensibles à la latence, tampons IPC/RDMA, blocs de journaux. |
| `Identity` | Aucun | Non | Repli de négociation sans transformation avec le même garde-fou `max_output_bytes`. |

## Organisation du module {#module-layout}

| Module | Exportations | Somme de contrôle / encadrement |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, protocole `Codec`, fonctions libres `encode` et `decode`. | Répartiteur à l’exécution sur tous les codecs + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Codec DEFLATE partagé ; CRC-32 + ISIZE pour gzip, Adler-32 pour zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Train de bits RFC 7932 + dictionnaire statique intégré. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Trames RFC 8878, vérification de somme de contrôle de contenu XXH64, dictionnaires bruts et entraînés. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Trames LZ4 standard/ignorables (sommes de contrôle XXH32 de bloc et de contenu) + blocs bruts. |

## `Algorithm` et négociation HTTP {#algorithm-and-http-negotiation}

`Algorithm` possède sept variantes et implémente `Display`, `Debug`, `PartialEq`
et `Eq` :

| Variante | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Notes |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Reconnaît `"gzip"` (insensible à la casse ASCII) | Conteneur RFC 1952 autour de DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Reconnaît `"deflate"` | DEFLATE brut RFC 1951 (sans enveloppe). |
| `Algorithm.Zlib` | `"deflate"` | *(sélectionnez `Algorithm.Zlib` explicitement)* | Conteneur zlib RFC 1950 ; partage le jeton HTTP avec `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Reconnaît `"br"` | Codec dense optimisé pour le texte RFC 7932. |
| `Algorithm.Zstd` | `"zstd"` | Reconnaît `"zstd"` | Codec à compromis vitesse/taux réglable RFC 8878. |
| `Algorithm.Lz4` | `"lz4"` | Reconnaît `"lz4"` | Codec haute vitesse à trames/blocs. |
| `Algorithm.Identity` | `"identity"` | Reconnaît `"identity"` | Passage direct sans opération. |

Les jetons inconnus retournent `Maybe.None`. Comme le jeton `"deflate"` de
HTTP est ambigu, `from_content_encoding` le projette vers `Algorithm.Deflate`
brut ; choisissez `Algorithm.Zlib` explicitement lorsque le pair utilise
l’encadrement zlib.

## Protocole `Codec` vs structures unités de codec {#codec-protocol-vs-unit-codec-structs}

`core.compress` définit un protocole direct `Codec` aux côtés de fonctions
libres de répartition à l’exécution :

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Méthodes inhérentes sur les structures unités intégrées des codecs"}
Les types unités intégrés des codecs (`Gzip`, `Deflate`, `Zlib`, `Brotli`,
`Zstd`, `Lz4`) exposent `ALGORITHM`, `encode`, `decode` et leurs extensions
propres comme éléments inhérents plutôt que dans des blocs `implement Codec for
...`. Appelez-les directement (tels que `Gzip.encode(...)`) lorsque l’algorithme
est connu statiquement, ou utilisez `core.compress.encode(algo, ...)` et
`core.compress.decode(algo, ...)` pour la répartition à l’exécution.
:::

## Méthodes des codecs et niveaux de compression {#codec-methods-and-compression-levels}

Tous les encodeurs retournent `Result<Int, CompressError>` avec le nombre
d’octets ajoutés à `out`. Tous les décodeurs acceptent `input: &[Byte]`, un
`max_output_bytes: Int` positif et `out: &mut List<Byte>`, et retournent le
nombre d’octets décodés ajoutés.

| Codec | Méthodes | Niveaux (défaut / repli hors plage) | Comportement au décodage |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` stocké, `1..=9` profondeur de recherche (défaut et repli `6`). | `decode` lit 1 ou plusieurs membres gzip complets consécutifs ; `decode_single` n’accepte qu’un seul membre. Valide le CRC16 d’en-tête (si présent), le CRC-32 de charge utile et ISIZE. Rejette les octets en queue, y compris le bourrage à zéro. |
| `Deflate` | `encode`, `decode` | `0` stocké, `1..=9` profondeur de recherche (défaut et repli `6`). | Décode un flux DEFLATE brut complet (blocs stockés, Huffman fixe et Huffman dynamique) ; rejette les octets en queue. |
| `Zlib` | `encode`, `decode` | `0` stocké, `1..=9` profondeur de recherche (défaut et repli `6`). | Décode un flux zlib, en validant les bits de contrôle CMF/FLG et la queue Adler-32. Les flux à dictionnaire prédéfini échouent avec `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (défaut et repli `4`) ; `window_bits` `10..=24` (défaut et repli `22`). | Décode un flux RFC 7932 complet à l’aide du dictionnaire statique intégré ; rejette les bits de bourrage finaux non nuls et les octets en queue. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` et niveaux rapides négatifs `-131072..=-1` (défaut, `0` et repli `3`). | Décode les trames standard et ignorables concaténées, en vérifiant la taille de contenu déclarée et la somme de contrôle XXH64 lorsqu’elle est présente. L’encodeur écrit au plus une correspondance par bloc compressé et omet la somme de contrôle optionnelle. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (défaut et repli `1`). | `encode` écrit des blocs indépendants de 64 Kio avec sommes de contrôle XXH32 de bloc et de contenu. `decode` lit les trames standard et ignorables (y compris les blocs dépendants) ; les identifiants de dictionnaire prédéfini échouent avec `DictionaryMismatch`. `encode_raw`/`decode_raw` opèrent sur un unique bloc sans trame. |

### Dictionnaires Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` et
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` acceptent soit un
[dictionnaire RFC 8878 entraîné](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
(portant le nombre magique `0xec30a437`, un identifiant de dictionnaire non nul,
des tables d’entropie et des décalages répétés), soit un préfixe d’historique
brut :

- Les dictionnaires entraînés embarquent leur identifiant dans l’en-tête de
  trame ; un identifiant manquant ou discordant produit
  `CompressError.DictionaryMismatch`.
- Les préfixes bruts ne portent aucun identifiant ; les appelants doivent
  fournir exactement la même tranche d’octets à l’encodage et au décodage.

## Protection contre les bombes de décompression et sémantique transactionnelle {#decompression-bomb-protection-and-transactional-semantics}

Chaque décodeur applique trois invariants de sûreté :

1. **Borne positive obligatoire :** `max_output_bytes <= 0` échoue
   immédiatement avec `CompressError.OutputTooLarge { limit: max_output_bytes }`.
   La borne plafonne le total d’octets ajoutés à travers tous les membres ou
   trames concaténés.
2. **Sortie transactionnelle :** Les décodeurs préparent les octets décodés
   dans un tampon interne et ne les ajoutent à `out` qu’une fois réussis tous
   les contrôles d’encadrement, de sommes de contrôle et d’octets en queue. Tout
   échec — même sur un second membre après la réussite d’un premier — laisse
   intacts les octets existants de `out`.
3. **Historique isolé :** Les octets déjà présents dans `out` avant l’appel ne
   sont jamais visibles par les références arrière LZ77.

:::caution{title="Budgétisation mémoire et limites en couches"}
Comme les décodeurs préparent la sortie décodée avant de l’ajouter à `out`, le
pic mémoire durant le décodage atteint jusqu’à deux fois la taille de la
charge utile décodée. Plafonnez toujours la taille de l’entrée compressée avant
le décodage, choisissez un `max_output_bytes` réaliste et — pour les archives
compressées telles que `.tar.gz` — faites suivre la décompression du
[lecteur tar strict](/fr/docs/stdlib/archive#strict-complete-stream-reading) et
de son propre `TarReadLimits`. Les sommes de contrôle (CRC-32, Adler-32, XXH32,
XXH64) détectent uniquement la corruption ; elles n’authentifient pas un
émetteur non fiable.
:::

## Taxonomie des erreurs {#error-taxonomy}

`CompressError` implémente `Display`, `Debug`, `PartialEq` et `Eq` :

| Variante | Champs publics / charge utile | Quand elle est retournée |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Nombre magique erroné, en-tête/arbre/référence arrière invalide, troncature, divergence de somme de contrôle, bourrage non nul ou octets en queue. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, expansion dépassant `max_output_bytes` ou débordement de taille de la liste de sortie. |
| `DictionaryMismatch` | *(aucun)* | Identifiant de dictionnaire Zstd manquant/discordant, ou drapeau de dictionnaire prédéfini activé dans un flux zlib ou LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Erreur déclarée pour un algorithme indisponible. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Erreur déclarée pour un stockage de sortie fixe insuffisant. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Erreur déclarée pour un niveau d’encodeur invalide. |
| `IoFailure` | `(Text)` | Erreur d’E/S ou dépassement de borne de taille (par exemple les contrôles de taille de `Zstd.encode`). |

## Limitations actuelles {#current-limitations}

- **Diagnostic de compilation source AOT native pour Brotli :** Sous
  l’interpréteur, `Brotli` encode et décode proprement les flux de référence.
  La compilation de `br_compressed` dans `core/compress/mod_brotli.vr` via le
  backend LLVM peut signaler `Unproven native array storage` ; exécutez les
  projets concernés avec `verum run --tier interpret`.
- **API tamponnée directe :** Les adaptateurs d’enveloppe en flux continu
  `Read`/`Write` ne sont pas encore fournis ; les codecs opèrent sur des
  tranches complètes en mémoire et des tampons `List<Byte>`.

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — jetons `Algorithm`, analyse insensible à la casse et couverture de `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — DEFLATE brut, gzip multi-membres, échecs CRC/ISIZE et zlib sous l’interpréteur. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — blocs bruts, flux encadrés, limites, décalages corrompus et sommes de contrôle XXH32 sous l’interpréteur. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — transformations du dictionnaire statique, contextes de blocs, limites de décodage et flux mal formés sous l’interpréteur. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — sommes de contrôle, dictionnaires bruts/entraînés, trames concaténées, décodage Huffman/FSE et limites sous l’interpréteur. |

## Voir aussi {#see-also}

- [`core.archive`](/fr/docs/stdlib/archive) — empaquetage tar composé au-dessus de `core.compress`.
- [`core.encoding`](/fr/docs/stdlib/encoding) — codecs JSON, Base64, hex et varint.
- [`core.net`](/fr/docs/stdlib/net) — intégration de transport HTTP `Content-Encoding`.

---
title: "core.compress — codecs de compression"
description: "Compression Gzip, DEFLATE brut, zlib, LZ4, Brotli et Zstd, décodage borné et sélection de codec."
status: regression-only
locale: "fr"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/fr/docs/stdlib/compress"
---

# `core.compress` — codecs de compression {#core-compress-compression-codecs}

Gzip, DEFLATE brut, zlib, LZ4, Brotli et Zstd fournissent des encodeurs et des
décodeurs bornés écrits en Verum. `Identity` copie les octets sans compression.

## Décoder un membre gzip {#decode-one-gzip-member}

Ce programme complet décode un membre gzip fixe et vérifie sa sortie.
Exécutez-le avec `verum run --tier interpret` dans un projet.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Un membre gzip complet contenant les octets UTF-8 de "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

L’exemple vérifie l’exécution dans l’interpréteur. Il n’établit pas la prise en charge AOT
native pour chaque opération de compression.

## Contrat de décodage {#decoding-contract}

Les méthodes de décodage ci-dessous prennent `input: &[Byte]`, un
`max_output_bytes: Int` positif et `out: &mut List<Byte>`. Elles renvoient
`Result<Int, CompressError>` avec le nombre d’octets ajoutés en cas de succès.

| Méthode | Entrée acceptée |
|---|---|
| `Gzip.decode` | Un ou plusieurs membres gzip complets consécutifs. |
| `Gzip.decode_single` | Exactement un membre gzip complet. |
| `Deflate.decode` | Un flux DEFLATE brut complet, sans conteneur. |
| `Zlib.decode` | Un unique flux zlib doté d’une fenêtre, d’un en-tête et d’une somme de contrôle Adler-32 valides. |
| `Lz4.decode` | Des trames LZ4 complètes, y compris les trames ignorables et les blocs dépendants. |
| `Lz4.decode_raw` | Un unique bloc LZ4 brut. |
| `Brotli.decode` | Exactement un flux Brotli complet. |
| `Zstd.decode` | Des trames Zstandard complètes, y compris les trames concaténées et ignorables. |
| `Zstd.decode_with_dict` | Des trames Zstandard avec un préfixe d’historique partagé ou un dictionnaire entraîné. |

La limite s’applique à la somme des octets ajoutés sur l’ensemble des membres ou des trames.
Les octets déjà présents en sortie sont conservés. Un échec laisse `out` inchangé,
y compris lorsqu’un membre ultérieur échoue après qu’un membre antérieur a été correctement décodé.
Le décodeur prépare sa sortie dans un tampon intermédiaire avant de l’ajouter ; dimensionnez donc la mémoire à la fois
pour le tampon décodé et pour la destination au lieu de traiter l’API comme un
lecteur en continu.

Le décodage Gzip valide les en-têtes, les champs d’en-tête facultatifs, le CRC d’en-tête lorsqu’il est
présent, le CRC32 de charge utile et ISIZE. DEFLATE prend en charge les blocs stockés, à codage de Huffman fixe et
à codage de Huffman dynamique. Les arbres de codes invalides, symboles réservés, références
arrière impossibles et entrées tronquées sont rejetés. Les octets finaux excédentaires, y compris
le remplissage par des zéros, sont rejetés ; `decode_single` rejette aussi un second membre gzip.
Les vérifications de CRC et de longueur détectent la corruption. Elles n’authentifient pas l’expéditeur.

## Flux Brotli {#brotli-streams}

Utilisez `Algorithm.Brotli` pour le contenu HTTP encodé avec `br`. Le décodeur
utilise automatiquement le [dictionnaire statique RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8).
Les références arrière peuvent traverser les frontières de méta-blocs au sein de la
fenêtre du flux. Les octets déjà dans `out` n’entrent jamais dans cet historique.

La limite `max_output_bytes` plafonne la sortie cumulée de tous les méta-blocs.
`Brotli.decode` vérifie le remplissage final avant d’ajouter le moindre octet.
La troncature, les bits de remplissage non nuls et les données finales excédentaires, y compris un second
flux, produisent `CorruptInput`. En cas d’erreur, `out` conserve son contenu d’origine.

L’interpréteur peut lire des flux issus des outils Brotli de référence et
écrire des flux qu’ils peuvent décoder. Lors de la compilation du décodeur depuis les sources,
le backend LLVM peut signaler `Unproven native array storage` pour une lecture de tableau
compacté dans [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Si vous rencontrez ce diagnostic, exécutez le projet avec `verum run --tier interpret`.

## Trames et dictionnaires Zstandard {#zstandard-frames-and-dictionaries}

Utilisez `Algorithm.Zstd` pour les trames ordinaires. Le décodeur accepte les blocs bruts, à octet
répété et compressés. Il vérifie les tailles de contenu déclarées et contrôle les 32 bits
de poids faible de la somme de contrôle XXH64 lorsqu’elle est présente. Chaque trame démarre avec un
historique vierge. Le contenu précédent de la destination ne peut pas satisfaire une référence arrière.

Pour la compression par dictionnaire, appelez `Zstd.encode_with_dict(input, dict, level, out)`
et `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Passez la même
tranche d’octets comme `dict` des deux côtés. Un [dictionnaire Zstandard](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) entraîné
inclut un identifiant, des tables d’entropie et des distances de correspondance initiales. Lorsqu’une trame
spécifie un identifiant de dictionnaire non nul, un identifiant manquant ou différent
produit `DictionaryMismatch`. L’historique brut n’a pas d’identifiant. Conservez séparément
la trace du bon préfixe, car le décodeur ne peut pas détecter de manière fiable
un préfixe brut différent.

## Limites et erreurs {#limits-and-errors}

Bornez l’entrée compressée avant d’appeler un décodeur et choisissez un budget de sortie
réaliste pour l’application. Une limite d’expansion positive ne remplace pas les limites
sur la taille des requêtes entrantes, les requêtes concurrentes ou le format à l’intérieur des octets
décodés. Pour une archive tar compressée par gzip, décodez d’abord, puis appelez le
[lecteur tar strict](/fr/docs/stdlib/archive#strict-complete-stream-reading) avec sa
propre politique de ressources.

| Erreur | Signification |
|---|---|
| `CorruptInput(Text)` | Cadrage invalide, troncature, somme de contrôle ou données compressées invalides. |
| `OutputTooLarge { limit }` | Limite de sortie non positive ou expansion dépassant le budget. |
| `UnsupportedAlgorithm(Algorithm)` | Erreur déclarée pour un algorithme indisponible. |
| `BufferTooSmall { need, have }` | Erreur déclarée pour un stockage de sortie fixe insuffisant. |
| `InvalidLevel { algo, level }` | Erreur déclarée pour un niveau d’encodeur invalide. |
| `DictionaryMismatch` | Dictionnaire incompatible ou indisponible. |
| `IoFailure(Text)` | Porteur d’erreur d’E/S ou de dépassement de taille (par ex. contrôles de taille dans `Zstd.encode`). |

Les interfaces zlib et LZ4 n’acceptent aucun dictionnaire prédéfini. Les flux qui en déclarent
un échouent avec `DictionaryMismatch`.

## Choisir un niveau de compression {#choose-a-compression-level}

Pour `Gzip.encode`, `Deflate.encode` et `Zlib.encode`, le niveau 0 stocke les blocs
sans compression. Les niveaux 1 à 9 définissent la profondeur de recherche des séquences
répétées. L’encodeur écrit des blocs stockés ou à codage de Huffman fixe. Un niveau hors
plage sélectionne 6.

`Lz4.encode` écrit des blocs indépendants jusqu’à 64 Kio avec sommes de contrôle par bloc et sur le
contenu. Les niveaux 1 à 12 contrôlent l’effort de recherche. Les autres valeurs sélectionnent le
niveau 1. Utilisez `Lz4.encode_raw` lorsque le format englobant fournit déjà le
cadrage et que le lecteur attend un unique bloc.

`Brotli.encode` accepte les niveaux 0 à 11 et utilise une fenêtre de 22 bits.
Des niveaux plus élevés autorisent une table de recherche plus grande et des correspondances plus courtes. Un
niveau hors plage sélectionne 4. Utilisez
`Brotli.encode_with(input, level, window_bits, out)` pour régler la fenêtre
de 10 à 24 bits. Les autres réglages de fenêtre sélectionnent 22.

`Zstd.encode` utilise des blocs bruts, des suites d’un octet répété et des correspondances avec des
octets antérieurs. Il écrit au plus une correspondance par bloc compressé. Les niveaux 1–5
et 6–22 sélectionnent deux tailles de table de recherche. Les niveaux négatifs jusqu’à −131072
sélectionnent une table plus petite, avec un pas de recherche plafonné à 64 octets. Le niveau 0 et
les valeurs hors de cette plage sélectionnent le niveau 3. L’encodeur omet la somme de contrôle
de contenu facultative. Les numéros de niveau n’impliquent pas le même taux de compression que
d’autres encodeurs.

## Organisation des modules {#module-layout}

| Module | Types et opérations |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Encodeur et décodeur DEFLATE partagés avec cadrage gzip et zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` et `Brotli.decode`. |
| `core.compress.mod_zstd` | Trames Zstandard, historique brut et dictionnaires entraînés. |
| `core.compress.mod_lz4` | Trames LZ4 et blocs bruts. |

Les implémentations Verum utilisent CRC32 pour gzip, Adler-32 pour zlib, XXH32
pour LZ4 et XXH64 pour les trames Zstandard. Vérifiez séparément les dépendances de chaque exécutable natif.

## Sélection d’algorithme {#algorithm-selection}

`Algorithm` contient `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` et
`Identity`. `content_encoding()` renvoie un jeton HTTP ;
`Algorithm.from_content_encoding(&Text)` analyse les jetons sans tenir compte de la casse et
renvoie `Maybe.None` pour un jeton inconnu.

| Algorithme | Jeton |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

L’utilitaire associe le jeton ambigu `deflate` au format brut `Deflate`. Lorsqu’un
protocole exige un cadrage zlib, sélectionnez explicitement `Algorithm.Zlib`.

## Protocole et répartition {#protocol-and-dispatch}

`Codec` déclare une constante associée `ALGORITHM` ainsi que des méthodes `encode` et `decode`.
L’encodage prend un niveau ; le décodage prend une limite de sortie. Tous deux acceptent une
tranche d’octets et une liste de sortie mutable et renvoient le nombre d’octets ajoutés
via `Result<Int, CompressError>`. Les types unitaires de codec intégrés (`Gzip`,
`Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) exposent `ALGORITHM`, `encode` et `decode`
en tant qu’éléments inhérents plutôt que par des blocs `implement Codec for ...`.

Passez un `Algorithm` aux fonctions libres `encode` et `decode` pour sélectionner un
codec à l’exécution. Avec `Algorithm.Identity`, les deux fonctions ajoutent les octets
d’entrée à la destination existante. Le décodage exige une limite positive. Si
l’entrée la dépasse, filtrez `CompressError.OutputTooLarge { limit }` pour lire
la limite fournie. La destination contient toujours exactement ses octets précédents.

## Voir aussi {#see-also}

- [Empaquetage d’archives](/fr/docs/stdlib/archive) — entrées nommées dans les octets décodés.
- [Formats d’encodage](/fr/docs/stdlib/encoding) — représentation de données, y compris JSON et Base64.
- [Réseau](/fr/docs/stdlib/net) — intégrations HTTP et transport.
- [Implémentation du décodeur](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)

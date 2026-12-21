---
sidebar_position: 2
title: simd
description: "SIMD portable — Vec<T,N>, Mask<N>, arithmétique, réduction, brassage (shuffle), lecture/écriture dispersée (gather/scatter), GPU."
status: regression-only
locale: "fr"
canonicalId: "stdlib/simd"
canonicalSha256: "7aaa373b8b4ad343"
slug: "/fr/docs/stdlib/simd"
---

# `core.simd` — SIMD portable {#core-simd-portable-simd}

Types de données vectorisés avec aiguillage selon la plateforme.

:::caution{title="Prise en charge de l’exécution"}
L’interpréteur construit et lit toutes les voies d’un `Vec<T, N>` via son tableau fixe. Les intrinsèques arithmétiques et de réduction utilisent encore des registres scalaires. La compilation native peut également s’arrêter lors de la preuve du stockage d’un tableau renvoyé. Voir les sections de construction et de réduction ci-dessous.
:::

| Fichier | Contenu |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, arithmétique, réduction, brassage, lecture/écriture dispersée, indicateurs CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `Block`, intrinsèques de périphérique |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: Int;
    const LANES_128: Int;
    const LANES_256: Int;
    const LANES_512: Int;
}

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Alias (largeurs les plus courantes) {#aliases-most-commonly-used-widths}

```verum
// 128 bits
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<Int8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 bits — mêmes types d’éléments, deux fois plus de voies
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<Int8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 bits
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<Int8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Construction {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // diffusion scalaire
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // aligné
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Le tableau des voies est privé. `from_array` prend exactement `N` éléments de type `T`, et `to_array` consomme le vecteur. `splat` évalue son argument une seule fois et le diffuse dans toutes les `N` positions. Par exemple, l’interpréteur préserve le bit de signe du zéro négatif binary32 dans chacune des quatre voies.

```verum
mount core.simd.{Vec, Vec4f};
mount core.intrinsics.float.{f32_from_bits, f32_to_bits};

fn main() {
    let bits = 2147483648_u32;
    let v: Vec4f = Vec4f.splat(f32_from_bits(bits));
    let lanes = v.to_array();
    for i in 0..4 { assert(f32_to_bits(lanes[i]) == bits); }
}
```

### Arithmétique {#arithmetic}

```verum
v.add(&other)    v.sub(&other)    v.mul(&other)    v.div(&other)
v.fma(&b, &c)                           // (self * b) + c, arrondi unique
v.abs()          v.neg()
v.min(&other)    v.max(&other)
```

### Réduction {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Arithmétique et réductions multi-voies"}
La réduction scalaire d’un vecteur à quatre voies contenant `10.0f32`, `20.0f32`, `30.0f32` et `40.0f32` échoue à produire le `100.0f32` attendu. L’addition de diffusions à quatre voies de `3.0f32` et `4.0f32` peut échouer à une vérification de stockage typé lors de la lecture du résultat. Pour du code interprété nécessitant une somme, consommez l’entrée avec `to_array()` et accumulez les éléments explicitement.

Sous macOS, le backend natif peut abaisser l’opération de diffusion sur tableau fixe. Un programme qui lit ensuite un tableau renvoyé via l’API publique de vecteur peut s’arrêter lors de l’abaissement natif avec `UnprovenArrayStorage`.
:::

### Comparaison → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(&other) -> Mask<N>        v.cmp_le(&other)
v.cmp_gt(&other)                    v.cmp_ge(&other)
v.cmp_eq(&other)                    v.cmp_ne(&other)
```

### Opérations conditionnelles via masques {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
v.masked_load(ptr, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr, mask: Mask<N>)
```

### Brassage / permutation {#shuffle-permute}

```verum
v.shuffle<const MASK: [UInt32; N]>(&other) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<const COUNT: USize>() -> Vec<T, N>
```

### Lecture / écriture dispersée (gather / scatter) {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base, indices, mask: Mask<N>, default) -> Vec<T, N>
v.masked_scatter(base, indices, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is (/* opaque — masque SIMD */);

// Alias
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| opération sur masque |
|---|
| `Mask<N>.all()` |
| `Mask<N>.none()` |
| `m.count() -> USize` |
| `m.any() -> Bool` |
| `m.all_active() -> Bool` |
| `m.and(&other)` |
| `m.or(&other)` |
| `m.not()` |


---

## Indicateurs de fonctionnalités CPU (constantes de compilation) {#cpu-feature-flags-compile-time-constants}

| constante de capacité | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Utilisés avec `@cfg` pour la compilation conditionnelle :

```verum
@cfg(HAS_AVX2)
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0);
    for chunk in (0..a.len()).step_by(8) {
        let va = Vec8f.load_aligned(&a[chunk]);
        let vb = Vec8f.load_aligned(&b[chunk]);
        acc = va.fma(&vb, acc);
    }
    acc.reduce_add()
}
```

L’attribut `@multiversion` est accepté mais pas encore exploité : aucune variante n’est émise et aucun aiguillage CPUID n’est généré, de sorte que la fonction exécute son unique corps écrit. Pour une compilation fixée à un seul jeu d’instructions, `@target_feature` fonctionne aujourd’hui — voir [intrinsics → platform](/fr/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Primitives SIMT pour les fonctions `@kernel` et l’orchestration de périphériques.

### Types {#types}

```verum
type GpuBackend is Cuda | Rocm | Metal | Vulkan;

type GpuDevice is {
    id: Int,
    name: Text,
    compute_capability: Int,
    memory_bytes: Int,
    max_threads_per_block: Int,
    max_shared_memory: Int,
    warp_size: Int,
};

type GpuConfig is {
    backend: GpuBackend,
    opt_level: Int,
    enable_tensor_cores: Bool,
    max_shared_memory: Int,
    default_block_size: Int,
    enable_async_copy: Bool,
    compute_capability: Int,
};

type GpuBuffer<T> is { ptr: Int, len: Int, size_bytes: Int, device_id: Int };

type TransferKind is HostToDevice | DeviceToHost | DeviceToDevice;

type Grid  is { x: Int, y: Int, z: Int };
type Block is { x: Int, y: Int, z: Int };
```

### Assistants Grid & Block {#grid-block-helpers}

| géométrie de lancement |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `Block.d1(x) Block.d2(x, y) Block.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Fabriques de configuration {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // sonder et choisir
```

### Intrinsèques de fil d’exécution (dans la portée `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

```verum
thread_id_x() -> Int       thread_id_y() -> Int       thread_id_z() -> Int
block_id_x() -> Int        block_id_y() -> Int        block_id_z() -> Int
block_dim_x() -> Int       block_dim_y() -> Int       block_dim_z() -> Int
grid_dim_x() -> Int        grid_dim_y() -> Int        grid_dim_z() -> Int

sync_threads()             sync_warp()
warp_size() -> Int
global_thread_id() -> Int
global_thread_id_2d() -> (Int, Int)
```

### Mémoire partagée {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Exemple — addition vectorielle élément par élément {#example-element-wise-vector-addition}

:::caution{title="La ligne de lancement ci-dessous ne compile pas"}

Tout dans ce bloc s’analyse correctement, à l’exception de l’appel `<<<…>>>` : les corps `@kernel` sont vérifiés aujourd’hui, le lancement depuis le code hôte ne l’est pas. Lisez ce lancement comme la surface prévue.
:::

```verum
@kernel
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn main() using [GpuDevice] {
    let cfg = GpuConfig.auto();
    let a = GpuBuffer.from_slice(&[1.0, 2.0, 3.0, 4.0]);
    let b = GpuBuffer.from_slice(&[10.0, 20.0, 30.0, 40.0]);
    let mut c = GpuBuffer<Float>.allocate(4);

    // ERREUR DE COMPILATION : pas encore pris en charge. La syntaxe de lancement `<<<grid, block>>>`
    // n’apparaît nulle part dans `grammar/verum.ebnf`, et les 29 occurrences dans la suite
    // de conformité GPU se trouvent à l’intérieur d’un COMMENTAIRE — le fichier
    // `gpu/kernel/kernel_launch.vr` de la suite indique « GPU kernel launch syntax
    // (<<<grid, block>>>) requires runtime » et laisse `fn main` avec seulement deux lignes
    // de commentaire et rien d’autre, validant que le CORPS du noyau est analysé sans erreur,
    // sans plus. (Ailleurs dans la suite, `<<<` apparaît comme code dans la spécification
    // d’opérateur invalide de l’analyseur lexical et dans un littéral here-string shell ;
    // aucun des deux n’est un lancement.)
    vec_add<<<Grid.d1(1), Block.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Primitives de balayage d’octets — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Les balayages d’octets utilisent des boucles scalaires. Les assistants de somme de contrôle et d’encodage partagent les implémentations portables des modules de somme de contrôle et d’encodage.

Démarrez `crc32c_update` avec zéro et passez son résultat précédent à chaque nouvel appel. Les encodeurs ajoutent à `out` et renvoient le nombre d’octets ajoutés. Le décodage renvoie ce compte en cas de succès. Une entrée mal formée laisse `out` inchangé et renvoie une position d’erreur mesurée en octets. Utilisez le Base64 standard avec remplissage et n’importe quelle casse pour l’entrée hexadécimale.

```verum
// Recherche d’un seul octet
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// N’importe quel octet parmi plusieurs
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indice, quel-motif)

// Terminateur d’en-tête HTTP (\r\n\r\n ou \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Sous-chaîne — two-way + balayage par blocs SIMD
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validation UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Saut des caractères structurels JSON / espaces blancs
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Encodage/décodage Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Encodage/décodage hexadécimal
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Cas d’usage :

| Primitive | Utilisation dans le framework |
|---|---|
| `find_byte` | Analyseur d’en-têtes HTTP/1.1 — trouver `\r\n`, `:`, `;` |
| `find_any_of` | JSON — trouver tout caractère structurel (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Détection de fin d’en-têtes HTTP (appel unique) |
| `find_subslice` | Correspondance de préfixe de routeur, recherche de chemin dans un tampon |
| `is_valid_utf8` | Décodage de texte à la frontière réseau |
| `skip_whitespace` | Pré-passe d’analyseur JSON |
| `crc32c` | Intégrité d’en-tête QUIC, sommes de contrôle de blocs BD |
| `base64_encode/decode` | Authentification HTTP Basic, JWT, transport binaire |
| `hex_encode/decode` | Affichage de condensats de hachage, format filaire bytea |

## Statut d’implémentation {#implementation-status}

| Couche | État actuel |
|---|---|
| Types `Vec<T, N>` / `Mask<N>` | Déclarés (69 opérations publiques) |
| Blocs `implement` de `SimdElement` pour toutes les primitives entières/flottantes | Implémenté |
| Déclarations `@intrinsic("simd_*")` | Déclaré |
| **Abaissement du backend LLVM vers les opérations vectorielles `<N x T>`** | **Repli scalaire mono-voie** — `SimdExtended` s'abaisse en opérations scalaires `f64` car le format binaire VBC ne transporte ni le type d'élément `T` ni le nombre de voies `N` ; les écritures vectorielles multi-voies interrompent l'exécution plutôt que d'ignorer silencieusement l'écriture |
| Aiguillage à l’exécution par fonctionnalités CPU `@multiversion` | Pas encore implémenté |
| Repli SWAR pour les cibles sans SIMD | Pas encore implémenté |
| Assistants de balayage d’octets de haut niveau (`simd.bytes`) | Déclaré |

## Références croisées {#cross-references}

- **[math → tensor](/fr/docs/stdlib/math)** — opérations tensorielles bâties sur SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/fr/docs/stdlib/intrinsics)** — les fonctions intrinsèques de plus bas niveau.
- **[Langage → attributs](/fr/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.

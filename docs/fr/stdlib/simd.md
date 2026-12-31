---
sidebar_position: 2
title: simd
description: "SIMD portable — Vec<T,N>, Mask<N>, arithmétique, réduction, brassage (shuffle), lecture/écriture dispersée (gather/scatter), GPU."
status: partial
status_detail: "core-tests/simd/bytes est stable sous l’interpréteur et core-tests/simd/gpu dispose d’une couverture partielle sous l’interpréteur pour les types de métadonnées ; l’abaissement vers les vecteurs matériels et les preuves de stockage des retours de tableaux natifs restent suivis."
locale: "fr"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/fr/docs/stdlib/simd"
---

# `core.simd` — SIMD portable {#core-simd-portable-simd}

Types de données vectorisés avec aiguillage selon la plateforme, métadonnées et intrinsèques de noyaux GPU, ainsi qu’utilitaires portables de balayage d’octets.

### Choisir une surface SIMD {#choosing-a-simd-surface}

| Besoin | Module | Pourquoi |
|---|---|---|
| Recherche d’octets, vérifications UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Routines portables au niveau octet bénéficiant d’une couverture stable sous l’interpréteur |
| Voies vectorielles à largeur fixe et masques portables | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Arithmétique par voie, brassages (shuffles), comparaisons et réductions |
| Métadonnées et intrinsèques de périphérique/grille/tampon GPU | `core.simd.gpu` | Géométrie de lancement de noyaux (`Grid`, `GpuBlock`) et descripteurs de tampons |
| Algèbre linéaire de haut niveau ou tenseurs | [`core.math`](./math.md) (`linalg`, `tensor`) | Décompositions matricielles, vues à pas (*strided*) et différenciation automatique |

## Démarrage rapide {#quick-start}

Commencez avec `core.simd.bytes` pour les sommes de contrôle portables et les codecs de tampons :

```verum
mount core.simd.bytes.{crc32c, base64_encode, hex_encode};

fn main() {
    let payload = "123456789";
    assert_eq(crc32c(payload.as_bytes()), 0xE3069283_u32);

    let mut encoded: List<Byte> = List.new();
    let b64_len = base64_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    let hex_len = hex_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    assert_eq(b64_len, 4);
    assert_eq(hex_len, 4);
}
```

### Découpage en anneaux {#ring-layering}

| Module | Anneau | Dépendances | Contenu |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Anneau 1 (`platform`, cohésif)** | Fondations et intrinsèques uniquement | `SimdElement`, `Vec<T, N>`, `Mask<N>`, constantes de fonctionnalités CPU, et types de noyaux et intrinsèques de périphérique `core.simd.gpu`. |
| `core.simd.bytes` | **Anneau 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Balayages d’octets de haut niveau (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C et utilitaires de tampons Base64/Hex. |

:::caution{title="Prise en charge de l’exécution"}
L’interpréteur construit et lit toutes les voies d’un `Vec<T, N>` via son tableau fixe. Les intrinsèques arithmétiques et de réduction utilisent des registres scalaires. La compilation native peut également s’arrêter lors de la preuve du stockage d’un tableau renvoyé. Voir les sections de construction et de réduction ci-dessous.
:::

| Fichier | Anneau | Contenu |
|---|---|---|
| `mod.vr` | Anneau 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, arithmétique, réduction, comparaison, brassage, lecture/écriture dispersée, constantes de fonctionnalités CPU |
| `gpu.vr` | Anneau 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, intrinsèques de périphérique et de mémoire partagée |
| `bytes.vr` | Anneau 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, utilitaires Base64/Hex |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Alias (largeurs les plus courantes) {#aliases-most-commonly-used-widths}

```verum
// 128 bits
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 bits — mêmes types d'éléments, deux fois plus de voies
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 bits
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Construction {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // diffuse un scalaire
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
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

Requiert `T: SimdElement + Numeric` :

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, arrondi unique
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Réduction {#reduction}

Requiert `T: SimdElement + Numeric` :

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Arithmétique et réductions multivoies"}
La réduction scalaire d’un vecteur à quatre voies contenant `10.0f32`, `20.0f32`, `30.0f32` et `40.0f32` ne produit pas le résultat attendu `100.0f32`. L’addition de diffusions à quatre voies de `3.0f32` et `4.0f32` peut échouer à un contrôle de stockage typé lors de la lecture du résultat. Pour le code destiné à l’interpréteur qui requiert une somme, consommez l’entrée avec `to_array()` et accumulez les éléments explicitement.

Sous macOS, le backend natif peut abaisser l’opération de diffusion sur tableau fixe. Un programme qui lit ensuite un tableau renvoyé via l’API publique de vecteurs peut s’interrompre lors de l’abaissement natif avec `UnprovenArrayStorage`.
:::

### Comparaison → `Mask<N>` {#comparison-maskn}

Requiert `T: SimdElement + Ord` :

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Opérations conditionnelles via masques {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Brassage / permutation {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Lecture / écriture dispersée (`gather` / `scatter`) {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// Alias
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Opération de masque | Comportement |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Toutes les `N` voies actives (`true`) |
| `Mask<N>.none() -> Mask<N>` | Aucune voie active (`false`) |
| `m.count() -> USize` | Nombre de voies actives |
| `m.any() -> Bool` | `true` si au moins une voie est active |
| `m.all_active() -> Bool` | `true` si toutes les voies sont actives |
| `m.and(other: Mask<N>) -> Mask<N>` | ET logique voie par voie |
| `m.or(other: Mask<N>) -> Mask<N>` | OU logique voie par voie |
| `m.not() -> Mask<N>` | NON logique voie par voie |

---

## Indicateurs de fonctionnalités CPU (constantes de compilation) {#cpu-feature-flags-compile-time-constants}

| Constante | Type | Condition cible |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Conditionnez les chemins spécifiques à une architecture avec `@cfg(target_feature = "...")` (ou inspectez les constantes booléennes à l’exécution ou à la compilation), et utilisez `load_unaligned` sur des tranches arbitraires (n’utilisez `load_aligned` que lorsque le pointeur satisfait `ptr.is_aligned_to(N * T.size)`) :

```verum
mount core.simd.Vec8f;

@cfg(target_feature = "avx2")
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0f32);
    let mut i = 0;
    while i + 8 <= a.len() && i + 8 <= b.len() {
        let va = Vec8f.load_unaligned(&a[i] as *const Float32);
        let vb = Vec8f.load_unaligned(&b[i] as *const Float32);
        acc = va.fma(vb, acc);
        i = i + 8;
    }
    acc.reduce_add()
}
```

L’attribut `@multiversion` est analysé et conservé sur les déclarations sans émettre de corps multi-versionnés ni de dispatch CPUID à l’exécution, de sorte que la fonction est compilée selon son unique corps écrit. Pour une compilation fixée à un seul jeu d’instructions, utilisez `@target_feature` — voir [intrinsèques → plateforme](/fr/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Métadonnées de compilation SIMT, descripteurs de géométrie de lancement et intrinsèques côté périphérique dans `core.simd.gpu` (Anneau 1).

`GpuBackend` énumère les **cibles de compilation** (`Cuda | Rocm | Metal | Vulkan`), ce qui est intentionnellement distinct de `core.math.gpu.GPUBackend` (disponibilité de périphérique, qui inclut `SYCL` et `None`). `GpuDevice` et `GpuBuffer<T>` sont de simples enregistrements descripteurs — `GpuDevice` n’est **pas** une déclaration `context`, et `GpuBuffer<T>` porte des métadonnées brutes de pointeur de périphérique sans méthodes d’allocation ni de transfert côté hôte dans `core.simd.gpu`.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` et `GpuBlock` exposent des champs de coordonnées `public` ; `GpuDevice`, `GpuConfig` et `GpuBuffer<T>` gardent leurs champs privés (construisez `GpuConfig` via ses méthodes fabriques ci-dessous).

### Utilitaires `Grid` & `GpuBlock` {#grid-gpublock-helpers}

| Constructeur / Méthode | Signature | Description |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Grille 1D `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Grille 2D `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Grille 3D `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Bloc de fils 1D `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Bloc de fils 2D `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Bloc de fils 3D `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Renvoie `self.x * self.y * self.z` |

### Fabriques de configuration {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 Kio partagés, bloc 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, copie asynchrone >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 Kio partagés, bloc 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 Kio partagés, bloc 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Intrinsèques de fils (à l’intérieur d’une portée `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Intrinsèques de mémoire partagée {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Exemple — définition de noyau et configuration de lancement {#example-kernel-definition-and-launch-configuration}

```verum
mount core.simd.gpu.{
    GpuConfig, Grid, GpuBlock,
    global_thread_id, sync_threads,
    shared_alloc, shared_load_f64, shared_store_f64,
};

@device(gpu)
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn plan_launch(len: Int) -> (GpuConfig, Grid, GpuBlock) {
    let cfg = GpuConfig.auto();
    let block = GpuBlock.d1(256);
    let blocks = (len + block.total_threads() - 1) / block.total_threads();
    (cfg, Grid.d1(blocks), block)
}
```

:::note{title="Mémoire de périphérique côté hôte et lancement de noyau"}
`core.simd.gpu` définit uniquement les cibles de compilation, la géométrie de lancement et les intrinsèques de fils et de mémoire partagée côté périphérique — il ne fournit ni allocation de tampon côté hôte (`GpuBuffer` n’a pas de méthodes de construction ni de transfert) ni syntaxe de lancement à triple chevron (`<<<...>>>`, absente de `grammar/verum.ebnf`). Pour les intrinsèques bas niveau de mémoire GPU hôte, de flux et de graphes, voir [`core.intrinsics.gpu`](/fr/docs/stdlib/intrinsics#gpu).
:::

---

## Primitives de balayage d’octets — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Les balayages d’octets utilisent des boucles scalaires. Les utilitaires de somme de contrôle et d’encodage partagent les implémentations portables des modules de sommes de contrôle et d’encodage.

Initialisez `crc32c_update` à zéro et passez son résultat précédent à chaque nouvel appel. Les encodeurs ajoutent à `out` et renvoient le nombre d’octets ajoutés. Le décodage renvoie ce compte en cas de succès. Une entrée mal formée laisse `out` inchangé et renvoie une position d’erreur mesurée en octets. Utilisez du Base64 standard avec remplissage et n’importe quelle casse pour les entrées hexadécimales.

```verum
// Recherche d'un octet unique
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// N'importe quel octet parmi plusieurs
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indice, quel-aiguille)

// Terminateur d'en-tête HTTP (\r\n\r\n ou \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Sous-chaîne — recherche scalaire au-dessus de find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Validation UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Saut des caractères structurels / espaces JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Encodage/décodage Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Encodage/décodage hexadécimal
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Cas d’usage :

| Primitive | Usage dans les frameworks |
|---|---|
| `find_byte` | Analyseur d’en-têtes HTTP/1.1 — trouver `\r\n`, `:`, `;` |
| `find_any_of` | JSON — trouver tout caractère structurel (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Détection de fin d’en-têtes HTTP (en un seul appel) |
| `find_subslice` | Correspondance de préfixe de routeur, recherche de chemin dans un tampon |
| `is_valid_utf8` | Décodage de texte à la frontière réseau |
| `skip_whitespace` | Pré-passe d’analyseur JSON |
| `crc32c` | Intégrité d’en-tête QUIC, sommes de contrôle de blocs BD |
| `base64_encode/decode` | Authentification HTTP Basic, JWT, transport binaire |
| `hex_encode/decode` | Affichage de condensats de hachage, format filaire bytea |

## Statut d’implémentation {#implementation-status}

| Couche | Statut / État | Suite de tests |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — déclaré avec opérations publiques de vecteurs et de masques ; le backend LLVM abaisse actuellement `SimdExtended` via un repli scalaire à voie unique | — |
| `core.simd.gpu` | `partial` — types algébriques de données pures, fabriques de configuration et déclarations d’intrinsèques de périphérique | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Anneau 2) | `stable` — balayages d’octets scalaires portables, validation UTF-8, CRC-32C, utilitaires Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Dispatch de fonctionnalités CPU à l’exécution `@multiversion` | Non implémenté — analysé et conservé sur les déclarations ; unique corps écrit compilé | — |

## Références croisées {#cross-references}

- **[math → tenseur](/fr/docs/stdlib/math)** — opérations tensorielles bâties sur SIMD/GPU.
- **[intrinsics → simd / gpu / bas niveau](/fr/docs/stdlib/intrinsics)** — les fonctions intrinsèques de niveau inférieur.
- **[Langage → attributs](/fr/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.

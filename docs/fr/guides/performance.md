---
sidebar_position: 5
title: Performances
description: Mesurer, comprendre et améliorer les performances en Verum.
locale: "fr"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/fr/docs/guides/performance"
---

# Performances {#performance}

Le code Verum est rapide dès le départ (LLVM AOT, analyse d'échappement CBGR) et peut être
rendu très rapide avec des efforts ciblés. Ce guide explique comment
mesurer et où consacrer ces efforts.

## Démarrage rapide {#quick-start}

Promouvez explicitement les paramètres de tranche ou de tableau fixe des boucles
internes chaudes vers des références de niveau 1 `&checked` afin que l'analyse
d'échappement garantisse un surcoût de vérification CBGR nul :

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## La vitesse de Verum {#the-speed-of-verum}

Attendez-vous, d'emblée, à :

| Charge de travail | Seuil par rapport au C |
|---|---|
| Boucles numériques serrées | 1× — parité |
| Structures riches en pointeurs | 1× — parité (vérifications CBGR éliminées par l'analyse de niveaux) |
| Serveurs asynchrones / liés aux E/S | comparable à Rust tokio |
| Opérations mathématiques / tensorielles | ≥1× avec SIMD |
| Charges riches en allocations | classe Mimalloc |

La parité avec le C est le seuil d'acceptation pour chaque classe de charge de travail : un
benchmark en dessous de 1× est un défaut en cours de résolution, jamais une cible
publiée. Des résultats supérieurs à la parité constituent l'objectif de conception lorsque
l'optimisation sur programme entier (fusion, dévirtualisation, élimination des
vérifications de bornes) voit davantage de contexte qu'un compilateur C ne le peut.

La variance à l'intérieur de cette plage reflète la qualité de la promotion des références
par l'analyse d'échappement CBGR dans votre code spécifique.

## Mesurez d'abord {#measure-first}

```bash
verum bench                              # exécuter toutes les fonctions @bench
verum profile --cpu [file.vr]            # temps écoulé du compilateur
verum profile --memory [file.vr]         # niveaux de référence du compilateur et modèle de coût statique
verum profile --compilation [file.vr]    # temps de compilation par phase
verum analyze --escape                   # rapport de promotion des niveaux de référence
verum analyze --refinement               # couverture des raffinements
verum build --timings                    # temps de compilation par phase
```

Écrivez des benchmarks sous forme de fonctions `@bench` sans argument
(découvertes dans `benches/`, `tests/` et `src/` par `verum bench`) :

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` invoque chaque fonction `@bench` sans argument à travers des
phases d'échauffement et de mesure, et calcule la médiane ainsi que les
intervalles de confiance. (Pour des harnais de chronométrage programmatiques
dans le code en dehors de `verum bench`, `core.runtime.Bencher` fournit
`Bencher.new()` et `.iter(...)`.)

Ne micro-optimisez jamais avant d'avoir profilé. En particulier :

- **Le surcoût CBGR est souvent nul** (promu en `&checked T`).
- **LLVM met en ligne (inline) agressivement** à `[optimization] level = 3` (compilations release).
- **`Iterator.fold` est généralement aussi rapide qu'une boucle écrite à la main.**

## Les 5 gains majeurs {#the-top-5-wins}

### 1. Activez le mode release {#1-turn-on-release-mode}

```bash
verum build --release
```

Les compilations debug par défaut sont 2 à 20× plus lentes. C'est le gain le plus important ;
mesurez toujours sur des compilations release.

### 2. Activez le LTO sur le profil release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # moins d'unités de traduction = meilleur inlining

[lto]
enabled = true
mode = "thin"          # ou "full" pour un pourcent de plus à un coût de compilation bien supérieur
```

Le LTO `thin` offre l'essentiel du bénéfice pour un temps de compilation environ 2× supérieur à l'absence
de LTO. Le LTO `full` ajoute quelques pourcents supplémentaires pour un temps de compilation 5 à 10× supérieur.

### 3. CPU cible spécifique {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # pour les machines sur lesquelles vous déploierez
# ou pour une architecture ISA de référence spécifique :
target_cpu = "x86_64-v3"
```

`native` débloque AVX2 / AVX-512 / BMI / FMA / tout ce dont dispose la cible.
Pour les binaires release distribués sur du matériel hétérogène, utilisez
`@multiversion` sur les fonctions chaudes (voir ci-dessous).

### 4. Promotion de niveau CBGR {#4-cbgr-tier-promotion}

Si `verum analyze --escape` indique un faible taux de promotion sur une fonction
chaude, réécrivez-la pour que le compilateur puisse prouver la portée locale. Causes courantes
d'échappement :

- Stocker une référence dans un enregistrement qui survit à la portée (utilisez
  `Heap<T>` pour posséder, ou `Shared<T>` pour partager).
- Passer une référence à une fonction opaque (le compilateur ne voit pas
  ce qu'il en advient).
- Retourner une référence depuis une fonction dont toutes les entrées sont possédées
  (la référence n'a rien à emprunter).

Après la réécriture, demandez explicitement `&checked T` — le compilateur
confirmera que la promotion était possible.

### 5. Choisissez la bonne structure de données {#5-choose-the-right-data-structure}

- **Balayages linéaires sur petit n** : `List<T>` bat `Set<T>` tant que l'ensemble
  n'est pas assez grand pour amortir le hachage. Règle empirique : < 16 éléments,
  préférez `List`.
- **Itération ordonnée + recherche** : `BTreeMap` plutôt que `Map`. Même compromis O(log n)
  vs O(1) qu'en Rust.
- **Producteur/consommateur** : préférez `channel` (MPSC) à `Mutex<List<T>>`
  + `Condvar`.

## Optimisations ciblées {#targeted-optimisations}

### SIMD explicite via `core.simd` {#explicit-simd-via-core-simd}

Le SIMD explicite nécessite une cible de déploiement connue. La requête de capacités CPU
de la plateforme ne dispose d'aucune implémentation exécutable, si bien que
`@cfg(target_has_feature("avx2"))` ne peut pas établir que la cible prend en charge
AVX2. Ne choisissez des instructions que lorsque la cible de déploiement les garantit.

Voir [`simd`](/fr/docs/stdlib/simd).

### Dispatch CPU à l'exécution avec `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Compilation en version unique"}

`@multiversion` exige au moins une entrée nommée `variant = "features"` ; ses
variantes sont enregistrées par le frontal, mais le compilateur émet un unique
corps compilé sans dispatch CPUID à l'exécution. Écrivez l'implémentation par
défaut de sorte qu'elle soit complète et correcte par elle-même, car c'est la
seule version exécutée.

:::

### `@inline(always)` et `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

À utiliser avec parcimonie — les heuristiques propres de LLVM sont très bonnes. Réservez ces attributs
aux cas où le profilage montre qu'ils comptent.

### Indications de déroulage de boucles et de vectorisation {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // compteur positionnel N, ou @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // ou positionnel @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Optimisation guidée par profil (PGO) {#profile-guided-optimisation}

L’optimisation guidée par profil (`--pgo`) n’est pas prise en charge par `verum build`. Pour les compilations de production, utilisez plutôt l’optimisation à l’édition de liens (LTO) et les profils de compilation :

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` expose `--release`, `--profile <NAME>`, `--lto thin|full` et les options d’inspection `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`) ; ni `--pgo` ni `--opt-level` ne sont acceptés en ligne de commande.

## Mémoire / allocation {#memory-allocation}

### Utilisez `Shared<T>` / `Heap<T>` à bon escient {#use-shared-heap-deliberately}

Chaque `Heap.new` / `Shared.new` est une allocation. Pour un chemin chaud
qui crée de nombreuses valeurs éphémères sur le tas, envisagez :

1. **Un tampon local** réutilisé d'une itération à l'autre.
2. **Une arène** (`core.mem.arena.GenerationalArena`) — une arène à pointeur
   d'octets non générique avec croissance par blocs figés et réinitialisation en
   masse en O(1).

### Préférez `&[T]` à `List<T>` dans les paramètres {#prefer-t-over-list-in-parameters}

Prendre `&List<T>` impose à l'appelant de disposer d'une `List` concrète ; prendre
`&[T]` est plus général et permet à l'appelant de passer une tranche (slice), un tableau
ou une sous-plage d'une `List`.

### Pré-allouez lorsque la taille est connue {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

contre

```verum
let out: List<_> = iter.map(transform).collect();   // dimensionne aussi correctement via size_hint()
```

La seconde forme peut être équivalente si l'itérateur fournit un
`size_hint` précis. Profilez les deux.

## Performances asynchrones {#async-performance}

### N'utilisez pas `await` à l'intérieur d'un verrou `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` est synchrone et bloque le fil d'exécution OS.
Conserver son `MutexGuard` à travers un point `.await` bloque le fil de travail
et sérialise les autres tâches. Rassemblez les données dont vous avez besoin,
relâchez le verrou, puis effectuez `await` :

```verum
// À éviter
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // bloque le fil de travail à travers .await
guard.commit(data);

// À faire
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Utilisez `spawn_blocking` pour le travail intensif sur CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Réserve un fil du pool de threads afin que l'exécuteur asynchrone continue de traiter
les autres tâches.

### Choisissez le bon exécuteur {#pick-the-right-executor}

Configurez l'ordonnanceur asynchrone sous `[runtime].async_scheduler` dans
`verum.toml`. `work_stealing` est la valeur par défaut (`multi_threaded` est
également disponible). Pour les charges monothread sensibles à la latence
(jeux, interfaces graphiques, embarqué), sélectionnez `single_threaded` — il
supprime le surcoût de synchronisation inter-fils à chaque réveil de tâche.

## Performances de vérification {#verification-performance}

### Mettez en cache les preuves SMT {#cache-smt-proofs}

Activé par défaut — les résultats sont indexés sur l'empreinte SMT-LIB de l'obligation.
D'une compilation à l'autre, un taux de succès d'environ 85 % est courant. Vérifiez avec :

```bash
verum smt-stats
```

### Évitez les quantificateurs non bornés {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` force le solveur à synthétiser des déclencheurs (triggers).
Chaque fois que possible, bornez le quantificateur : `forall x in 0..n. P(x)`.

### Réfléchissez les prédicats courants {#reflect-common-predicates}

Au lieu de dupliquer en ligne un prédicat de 10 lignes dans 50 raffinements différents,
extrayez-le dans une fonction réfléchie. Le solveur réutilise l'axiome à travers
toutes les obligations.

## Performances de compilation {#compile-time-performance}

Si `verum build` est lent sur les compilations complètes :

```toml
[profile.dev]
codegen_units = 256      # plus de parallélisme
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` indique où passe le temps. Points chauds typiques :

- Analyse sémantique et analyse d'échappement CBGR dans le code riche en génériques.
- Vérification formelle lorsque de nombreuses fonctions `@verify(formal)`
  comportent de grandes obligations.
- Abaissement AOT natif (VBC vers LLVM) lorsque le LTO est réglé sur `full`.

## Voir aussi {#see-also}

- **[intrinsics](/fr/docs/stdlib/intrinsics)** — primitives de performance
  bas niveau.
- **[simd](/fr/docs/stdlib/simd)** — vectorisation portable.
- **[Dépannage](/fr/docs/guides/troubleshooting)** — lorsque les performances sont
  catastrophiquement mauvaises.
- **[Architecture → niveaux d'exécution](/fr/docs/architecture/runtime-tiers)**
  — le modèle d'exécution interpréteur / AOT, les niveaux de sûreté CBGR et
  les cinq profils d'exécution.

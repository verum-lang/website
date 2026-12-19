---
sidebar_position: 18
title: Attributs
description: "Documentation Verum : Attributs."
locale: "fr"
canonicalId: "language/attributes"
canonicalSha256: "021c9356efed2a3c"
slug: "/fr/docs/language/attributes"
---

# Attributs {#attributes}

Les attributs (écrits `@name` ou `@name(args)`) sont des annotations traitées
à la compilation. Ils couvrent la dérivation automatique, la FFI, la vérification, les indications
d’optimisation, les tests, la compilation conditionnelle et les macros personnalisées.

Cette page est une vue d’ensemble. La liste exhaustive se trouve dans le
**[Registre des attributs](/fr/docs/reference/attribute-registry)**.

## Syntaxe {#syntax}

```verum
@derive(Clone)                             // sur un type
@verify(thorough)                         // sur une fonction
@cfg(feature = "gpu")                      // sur tout élément
@test                                      // marque un test
pub fn api_entry() { ... }
```

Formes :
- `@name` — nu.
- `@name(args)` — avec arguments.
- `@name[tokens]` — forme à arbre de jetons.
- `@name{block}` — forme délimitée par des accolades.

Les attributs s’attachent à l’élément **suivant**. Les attributs internes
(attachés à l’élément englobant) utilisent `#!` — rares en Verum.

## Familles d’attributs courantes {#common-attribute-families}

### Dérivations — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, Debug, Eq, Hash, Serialize, Deserialize)
type Config is { ... }
```

Chaque dérivation est une macro procédurale sous `core.derives`.

### Disposition mémoire — `@repr` {#layout-repr}

```verum
@repr(C)           type CStruct   is { ... };   // disposition compatible C
@repr(transparent) type Wrapper   is (Inner);   // champ unique transparent
@repr(align(16))   type Aligned   is { ... };   // force l'alignement
@repr(packed)      type Packed    is { ... };   // sans remplissage
```

### Vérification — `@verify` {#verification-verify}

```verum
@verify(runtime)      // assertions uniquement
@verify(static)       // flux de données + CBGR (par défaut)
@verify(formal)       // vérification formelle (recommandé)
@verify(fast)         // délai court ; peut abandonner sur les buts difficiles
@verify(thorough)     // met plusieurs stratégies en concurrence en parallèle
@verify(certified)    // validation croisée + certificat de preuve exportable
@verify(synthesize)   // synthétise un terme à partir de la spécification
```

La stratégie contrôle **quel type de garantie** vous souhaitez ; le
sous-système de solveurs choisit **quel moteur** décharge l’obligation
(adaptateur unique ou portefeuille) via le routeur de capacités.

**Sémantique des stratégies :**

| Stratégie | SMT ? | Multiplicateur de délai | Validation croisée | Export de cert. | Quand l’utiliser |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | s.o. | — | — | dév / débogage, accepte un coût à l’exécution. |
| `static` | — | s.o. | — | — | vérifications structurelles / CBGR uniquement. |
| `formal` | ✓ | 1× | — | — | par défaut pour les obligations de raffinement. |
| `fast` | ✓ | 0.3× | — | — | IDE / à la frappe, accepte une couverture partielle. |
| `thorough` | ✓ | 2× | portefeuille | — | compilations de version (*release*), sans contrainte de temps. |
| `certified` | ✓ | 3× | portefeuille + rejeu dans le noyau | ✓ | livraison de preuves sous forme d’artefacts. |
| `synthesize` | ✓ | 5× | — | — | dériver le corps de fonctions depuis des spécifications. |

Les réglages côté solveur (délais, plafonds de mémoire, stratégie de quantificateurs,
mise en cache, etc.) résident dans le manifeste sous `[verify.solver]` et
dans le manuel de l’opérateur à
**[vérification → réglage des solveurs](/fr/docs/verification/solver-tuning)**.

Le routeur de capacités (classe de théorie → moteur) est documenté dans
**[vérification → routage SMT](/fr/docs/verification/smt-routing)**.

**Priorité** (de la plus haute → à la plus basse, lorsque plusieurs sources définissent une
politique de vérification) :

1. Option CLI (`verum verify --strategy thorough`).
2. `[verify.profiles.<name>]` si `--verify-profile <name>` est défini.
3. `[verify.modules."<path>"]` pour les fonctions de ce sous-arbre de modules.
4. Attribut `@verify(<strategy>)` sur la fonction.
5. `[verify].default_strategy` au niveau supérieur.
6. Valeur par défaut intégrée (`formal`).

**Surcharge par fonction :**

```verum
@verify(certified)
@verify(timeout = 60_000)         // surcharge le multiplicateur de délai de la stratégie
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... corps de preuve formelle ...
}
```

Au niveau de la phase, `VerificationConfig.mode` (défini dans `[verify]`)
sert de repli pour les fonctions **non** annotées :

| `[verify].mode` | Effet sur `fn` sans `@verify` |
|---|---|
| `runtime` | ignore entièrement le SMT (équivalent à `@verify(runtime)`) |
| `auto` | exécute le SMT (équivalent à `formal` par défaut) |
| `proof` | (réservé — futur routage par rejeu de preuves dans le noyau) |

### Déterminisme — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // avertissement sur appel non déterministe (par défaut)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // erreur sur appel non déterministe
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` est un **contrat structurant de déterminisme flottant**.
Il verrouille la fonction sur une sémantique virgule flottante reproductible au bit près
sur toute implémentation conforme :

1. **Mode d’arrondi** — arrondi au plus proche, pair en cas d’égalité. Le corps ne peut pas ouvrir de
   portée `with_rounding(...)`.
2. **Aucune contraction FMA** — la génération de code émet `mul + add` séparément même
   sur du matériel doté d’un FMA natif. Deux arrondis, pas un.
3. **Restriction sur libm** — les appels vers la libm d’exécution sont limités au
   sous-ensemble canonique [`core.math.ieee754_deterministic`](/fr/docs/stdlib/math)
   (fonctions transcendantes correctement arrondies dérivées de CORE-MATH).
   La libm système (où glibc et libm de macOS diffèrent sur le dernier bit pour
   `sin/cos/exp/log`) est signalée par un diagnostic.

La propriété *se propage* : un corps `@deterministic_fp` qui appelle une
fonction non déterministe en virgule flottante émet un diagnostic sur le site d’appel —
**avertissement** sous la rigueur par défaut (facilite l’adoption incrémentale),
**erreur bloquante** sous `(strict)` (le chemin du consensus / noyau).

#### Pourquoi ceci existe plutôt que `@pure` {#why-this-exists-not-pure}

`@pure` (et la forme à mot-clé de première classe `pure fn`) affirme l’absence
d’effets de bord — la propriété orthogonale `Pure` dans l’ensemble
`verum_types::computational_properties`. Le déterminisme flottant est une propriété
*différente* : une fonction peut être `Pure` mais non déterministe
(utilise FMA, `sin` de glibc) ou non-`Pure` mais déterministe (journalise, tout en
n’utilisant que le sous-ensemble libm déterministe). Deux attributs, deux axes.

#### Quand l’utiliser {#when-to-use-it}

| Chemin | Recommandation |
|---|---|
| Calcul de hachage de bloc / racine d’état de consensus | `@deterministic_fp(strict)` |
| Pas CPTP / Lindblad sur matrices densité d’holons | `@deterministic_fp(strict)` |
| Génération de polynômes de trace STARK / Halo2 | `@deterministic_fp(strict)` |
| Noyau numérique à compilation reproductible | `@deterministic_fp(strict)` |
| Rendu d’interface lié aux performances, boucles critiques de simulation | laisser sans annotation (libm système + FMA bienvenus) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(...) -> ...;
```

### Optimisation — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { ... }

@cold
fn error_path() { ... }

@vectorize(lanes = 8)
fn sum(xs: &[Float]) -> Float { ... }

@unroll(factor = 4)
fn process(xs: &[Int]) { for x in xs { ... } }
```

### Tests — `@test`, `@bench` {#testing-test-bench}

```verum
@test
fn foo_works() { ... }

@test(property)
fn sort_is_idempotent(xs: List<Int>) { ... }

@bench
fn throughput_bench(c: &mut Criterion) { ... }
```

### Compilation conditionnelle — `@cfg` {#conditional-compilation-cfg}

Des conditions empilées sur une déclaration doivent toutes être satisfaites. Une condition sur un cas
de somme contrôle si ce cas existe. Une condition sur un champ nommé de charge utile
contrôle les champs disponibles pour les constructeurs et les motifs.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Sur macOS, `Data` possède un champ et `Darwin` est disponible. Sur Windows,
`Data` possède aussi `extra`, et `ArmWindows` est disponible sur AArch64.

`@cfg` n’est pas limité aux déclarations. Il conditionne aussi un **bloc
d’instructions**, une **méthode dans un bloc `implement`**, et il peut être lu
comme une **valeur `Bool`** :

```verum
fn tune() {
    // Bloc d'instructions : les blocs exclus ne sont ni compilés NI
    // vérifiés par les types, ils peuvent donc référencer des noms propres à une plateforme.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Position de valeur : la valeur de vérité du prédicat lui-même.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Un bloc conditionné est une **instruction**, et c’est le seul endroit où les deux rôles
sont faciles à confondre. Une instruction ne produit aucune valeur, donc une chaîne de blocs
`@cfg` ne peut pas constituer le résultat d’une fonction — la fonction arrive au bout et
renvoie `Unit` :

```verum
// INCORRECT — le corps est composé de deux instructions, donc `pick` renvoie Unit et le
// type déclaré n'est jamais satisfait. Le diagnostic porte sur la
// signature, pas sur l'un ou l'autre bloc.
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Exprimez-le avec `return`, ce qui préserve la structure par plateforme :

```verum
fn pick() -> Text {
    @cfg(target_os = "windows")      { return ";"; }
    @cfg(not(target_os = "windows")) { return ":"; }
}
```

ou, lorsque les plateformes ne diffèrent que par une valeur, remontez le prédicat dans une
expression et conservez un seul point de sortie :

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}
```

Préférez la seconde forme lorsque les branches sont des valeurs et la première lorsqu’elles
sont des procédures — un corps d’instructions `@asm` ou d’appels système est déjà un bloc
d’instructions, et son conditionnement ne demande rien de plus.

La forme avec `return` apporte aussi la réponse à la question qu’elle soulève : que se
passe-t-il sur une cible qu’aucune branche ne nomme. Rien n’oblige les branches à être exhaustives,
donnez donc à la fonction une expression finale simple comme cas général et laissez les
branches conditionnées être les exceptions :

```verum
fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }

    // Toute autre cible — c'est la valeur de la fonction quand aucune branche n'a tourné.
    4096
}
```

Une fonction écrite ainsi est totale par construction : ajouter une quatrième
plateforme ne peut pas la transformer silencieusement en un bouchon renvoyant `Unit`, car l’expression
finale est toujours présente. Utilisez ce motif chaque fois qu’une valeur par défaut raisonnable existe — et
là où il n’en existe pas, l’absence doit être explicite, et non un corps qui se termine discrètement
après la dernière branche.

```verum
implement UnixStream {
    // Un corps par plateforme sous un même nom — c'est l'idiome,
    // pas un contournement. Exactement un seul survit pour une cible donnée.
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Un corps exclu est **supprimé**, et non simplement ignoré à l’exécution : il n’est
jamais vérifié par le système de types, il peut donc utiliser des imports et des intrinsèques qui n’existent que
sur sa propre cible — ce qui rend justement utilisable l’idiome des méthodes par plateforme.
À l’inverse, un nom dont un bloc a besoin doit être conditionné de la même
manière que le bloc ; un import conditionné pour une plateforme et utilisé sans garde est
une erreur sur toutes les autres.

### Assistants de sérialisation {#serialisation-helpers}

```verum
@derive(Serialize, Deserialize)
type Message is {
    @serialize(rename = "user_id", skip_if_null)
    id: Maybe<Int>,
    payload: Bytes,
};
```

### Validation {#validation}

```verum
type User is {
    @validate(min = 1, max = 120)
    age: Int,
    @validate(matches = rx#"^[a-z0-9]+$")
    username: Text,
};
```

### Documentation {#documentation}

Les commentaires `///` sont du sucre syntaxique pour `@doc("...")`. Attachez les chaînes de documentation
explicitement via `@doc("...")` lors de la génération programmatique de documentation.

### Extraction de programmes {#program-extraction}

```verum
// Extrait une preuve constructive sous forme de code exécutable (cible Verum par défaut).
@extract
public fn double(n: Int) -> Int { n + n }

// Extrait vers Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Lie une spécification vérifiée à un intrinsèque d'exécution sans perdre
// la signature de surface vérifiée par preuve.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Voir **[Vérification → Extraction de programmes](/fr/docs/verification/program-extraction)**
pour le guide complet et **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry#program-extraction)**
pour le tableau par attribut.

## Cibles des attributs {#attribute-targets}

Chaque attribut déclare les positions syntaxiques où il peut apparaître —
c’est l’intention de conception, et elle ne s’applique pas actuellement telle que testée.
`@repr(C)` appliqué directement à une fonction (`@repr(C) fn f() {}`) a été
vérifié avec `verum check` et `verum verify` : aucun des deux ne l’a
rejeté, tous deux ont rapporté la fonction comme prouvée/propre. **La transcription qui
figurait ici a été retirée plutôt que corrigée** — la validation des cibles d’attributs
pour `@repr(C)` sur une fonction ne la rejette pas actuellement,
de sorte qu’une transcription d’« erreur de compilation » déformerait ce qui se passe
réellement. Le fait que cela soit appliqué pour d’autres attributs mal placés n’est pas
testé.

Voir **[Registre des attributs](/fr/docs/reference/attribute-registry)** pour
la liste complète des cibles et de leur sémantique.

## Attributs personnalisés {#custom-attributes}

Les attributs définis par l’utilisateur sont des macros procédurales (voir
**[Métaprogrammation](/fr/docs/language/meta/overview)**) :

```verum
@meta_macro
meta fn benchmark(f: quote) -> quote {
    quote {
        ${f}
        @test
        fn ${f.name}_bench() {
            let start = Time.now();
            ${f.name}();
            print(f"${f.name} took {start.elapsed()}");
        }
    }
}

@benchmark
fn hot_path() { ... }
```

## Empilement {#stacking}

Plusieurs attributs s’empilent de haut en bas :

```verum
@cfg(feature = "gpu")
@derive(Debug, Clone)
@verify(thorough)
pub fn gpu_entry() { ... }
```

Le compilateur les applique dans l’ordre déclaré.

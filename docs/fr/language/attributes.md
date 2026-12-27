---
sidebar_position: 18
title: Attributs
description: "Annotations @name à la compilation en Verum : dérivations, disposition mémoire, vérification, FFI, optimisation, tests et compilation conditionnelle."
locale: "fr"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/fr/docs/language/attributes"
---

# Attributs {#attributes}

Les attributs (notés `@name` ou `@name(args)`) sont des annotations évaluées à la
compilation et attachées à la déclaration, au bloc, au champ, à la variante, à
la branche de `match` ou à la boucle qui les suit immédiatement. Ils contrôlent
la dérivation de protocoles, la disposition mémoire, la stratégie de
vérification, la liaison FFI, les indications d’optimisation, les tests et la
compilation conditionnelle.

Cette page constitue le guide d’utilisation. Pour le tableau complet par
attribut et les codes de validation, consultez le
**[Registre des attributs](/fr/docs/reference/attribute-registry)**.

## Démarrage rapide {#quick-start}

Combinez `@derive(Clone, PartialEq, Eq)`, `@repr(C)` et `@inline(always)` sur un
type et une fonction utilitaire dans un même fichier exécutable :

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Syntaxe {#syntax}

```verum
@derive(Clone, PartialEq)                  // sur un type
@verify(thorough)                          // sur une fonction
@cfg(feature = "gpu")                      // sur n’importe quel élément ou bloc
@test                                      // marque un test unitaire
public fn api_entry() { ... }
```

Formes :

- `@name` — attribut nu (sans arguments).
- `@name(arg1, arg2)` — arguments positionnels.
- `@name(key = value)` ou `@name(key: value)` — arguments nommés (`=` est
  privilégié dans le nouveau code ; `=` et `:` sont tous deux acceptés par la
  grammaire).

Les attributs s’attachent toujours à l’élément **suivant**. Les attributs au
niveau du module (tels que `@profile(systems)`, `@no_implicit_prelude` ou
`@cfg(...)`) sont placés directement au-dessus de l’en-tête `module`. Verum
utilise uniformément le préfixe `@` et ne possède pas de syntaxe d’attributs
entre crochets.

## Familles d’attributs courantes {#common-attribute-families}

### Dérivations — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Sur le chemin de compilation standard des sources, le compilateur déploie :

- `Clone` (avec `@clone(copy)` optionnel sur les champs `Copy`), `PartialEq`,
  `Eq` et `Hash` pour les enregistrements nominaux et les types sommes.
- `Ord` et `Default` pour les enregistrements du projet non vides (`PartialOrd`
  est fourni automatiquement par l’implémentation générique de la bibliothèque
  standard pour `Ord`).

Demander un protocole non pris en charge dans `@derive(...)` émet
l’avertissement `W0507` ; implémentez ce protocole explicitement avec
`implement Proto for T { ... }`. Consultez
**[Implémentations de protocoles dérivées](/fr/docs/language/meta/derives)**.

### Disposition mémoire — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // disposition compatible C
@repr(transparent) type Wrapper is (Int);                   // disposition identique au type interne
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // force un alignement sur 16 octets
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // supprime le bourrage entre champs

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` n’est valide **que sur les types** (jamais sur les fonctions).
`@bitfield` ne peut pas être combiné avec `@repr` ni avec `@packed`.

### Vérification — `@verify` {#verification-verify}

```verum
@verify(runtime)           // assertions à l’exécution uniquement
@verify(static)            // vérifications statiques au niveau des types et du CBGR
@verify(formal)            // vérification SMT complète (valeur par défaut recommandée en production)
@verify(fast)              // délai court ; peut abandonner sur les buts difficiles
@verify(proof)             // preuve par tactiques fournie par l’utilisateur, revérifiée par le noyau
@verify(thorough)          // course de solveurs en portfolio avec délai étendu + vérifications de terminaison
@verify(reliable)          // thorough + accord unanime entre deux solveurs
@verify(certified)         // reliable + certificat de preuve exportable revérifié par le noyau
@verify(synthesize)        // synthétise un terme à partir de la spécification
@verify(complexity_typed)  // vérification en temps polynomial par arithmétique bornée
@verify(coherent_static)   // vérifications statiques de cohérence opérationnelle
@verify(coherent_runtime)  // coherent_static + émission d’un moniteur à l’exécution
@verify(coherent)          // vérification bidirectionnelle complète de cohérence statique + à l’exécution
```

La stratégie détermine **quel type de garantie** vous souhaitez ; le
sous-système de solveurs choisit **quel moteur** décharge l’obligation via le
routeur de capacités.

**Sémantique des stratégies :**

| Stratégie | SMT ? | Multiplicateur de délai | Validation croisée | Export de cert. | Cas d’utilisation |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | dev / débogage, coût à l’exécution accepté |
| `static` | — | n/a | — | — | vérifications structurelles / CBGR (références générationnelles à capacités) uniquement |
| `formal` | ✓ | 1× | — | — | valeur par défaut pour les obligations de raffinement |
| `proof` | ✓ / tactic | 1× | revérification par le noyau | — | preuves par tactiques fournies par l’utilisateur |
| `fast` | ✓ | 0.3× | — | — | IDE / à la saisie, couverture partielle acceptée |
| `thorough` | ✓ | 2× | portfolio | — | builds de release, invariants obligatoires et terminaison |
| `reliable` | ✓ | 2× | accord entre deux solveurs | — | code à haute assurance exigeant l’accord des solveurs |
| `certified` | ✓ | 3× | portfolio + rejeu par le noyau | ✓ | livraison de certificats de preuve exportables |
| `synthesize` | ✓ | 5× | — | — | dériver des corps de fonctions à partir des spécifications |
| `complexity_typed` | ✓ | borné | — | — | fragments en temps polynomial par arithmétique bornée |
| `coherent_static` | ✓ | 1× | — | — | vérifications de cohérence opérationnelle à la compilation |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` plus émission d’un moniteur à l’exécution |
| `coherent` | ✓ | 2× | bidirectionnel | — | validation complète de cohérence statique + à l’exécution |

Les réglages côté solveur (délais d’expiration, limites mémoire, stratégie de
quantificateurs, mise en cache) résident dans `verum.toml` sous
`[verify.solver]` — consultez
**[Vérification → réglage du solveur](/fr/docs/verification/solver-tuning)** et
**[Vérification → routage SMT](/fr/docs/verification/smt-routing)**.

**Priorité** (de la plus élevée à la plus basse) :

1. Option CLI (`verum verify --mode thorough` ou `-m thorough`).
2. `[verify.profiles.<name>]` si `--verify-profile <name>` est défini.
3. L’attribut `@verify(<strategy>)` sur l’élément.
4. `[verify].default_strategy` au niveau supérieur.
5. La valeur par défaut intégrée (`formal`).

:::note{title="Surcharges par module dans le manifeste"}
`[verify.modules."<path>"]` est accepté par l’analyseur du manifeste `verum.toml`
comme section réservée pour l’avenir, mais la répartition par module n’est pas
encore câblée dans le pipeline de vérification. Utilisez des attributs
`@verify(...)` au niveau des éléments ou des profils nommés
`[verify.profiles.<name>]` avec `--verify-profile` pour les surcharges actives.
:::

`@verify` n’est pas répétable (`W0403` s’il est empilé deux fois sur un même
élément). Enchaînez les stratégies de repli dans un seul attribut
(`@verify([proof, static, runtime])`) :

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... corps de preuve formelle ...
}
```

La vérification de repli à l’échelle du projet se configure dans `verum.toml` via
`[verify].default_strategy` (pour le pipeline de vérification) et
`[profile.<name>].verification` (pour les profils de compilation) :

```toml
[verify]
default_strategy = "formal"       # l’une quelconque des 13 stratégies de la grammaire

[profile.release]
verification = "certified"        # toute stratégie ou "none" (en minuscules, sans tirets bas)
```

| Paramètre | Défaut | Valeurs acceptées |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | L’une quelconque des 13 stratégies de la grammaire (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` ou tout niveau de vérification sérialisé en minuscules (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Déterminisme — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // avertissement si un appelé est non déterministe (par défaut)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // erreur si un appelé est non déterministe
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` est un **contrat structurant de déterminisme en virgule
flottante (FP)** qui verrouille la fonction sur une sémantique flottante
reproductible au bit près :

1. **Mode d’arrondi** — arrondi au plus près, au pair en cas d’égalité ; le
   corps ne peut pas ouvrir de portée `with_rounding(...)`.
2. **Pas de contraction FMA** — la génération de code émet des instructions
   `mul` + `add` distinctes, même sur le matériel disposant du FMA natif.
3. **Restriction de la bibliothèque mathématique** — les appels transcendants
   sont limités au sous-ensemble canonique
   [`core.math.ieee754_deterministic`](/fr/docs/stdlib/math). Les appels aux
   fonctions `libm` de la plateforme sont signalés.

La propriété se propage : appeler une fonction non marquée comme déterministe en
virgule flottante émet un avertissement sous `@deterministic_fp` et une erreur
bloquante sous `@deterministic_fp(strict)`.

#### Pourquoi cet attribut est distinct de `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (et son alias `@pure`) déclare la propriété computationnelle `Pure` à
la compilation (aucun effet de bord, coût nul à l’exécution). Le déterminisme
flottant constitue un axe indépendant : une fonction peut être pure tout en
dépendant du matériel (en utilisant le FMA ou la `libm` de la plateforme), ou
impure tout en étant déterministe en virgule flottante (en journalisant tout en
restreignant les opérations flottantes au sous-ensemble déterministe).

| Chemin | Recommandation |
|---|---|
| Calcul de hachage de bloc / racine d’état de consensus | `@deterministic_fp(strict)` |
| Pas CPTP / Lindblad sur matrices densité de holons | `@deterministic_fp(strict)` |
| Génération de polynômes de trace STARK / Halo2 | `@deterministic_fp(strict)` |
| Noyau numérique de compilation reproductible | `@deterministic_fp(strict)` |
| Rendu d’interface critique en performance, boucles chaudes de simulation | laisser sans annotation (FMA + maths natives autorisés) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optimisation — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` accepte `@vectorize`, `@vectorize(force)` ou
  `@vectorize(width: N)` sur des boucles ou des fonctions.
- `@unroll(N)` et `@unroll(full)` s’appliquent aux **boucles** (`@no_unroll`
  désactive le déroulage).
- Les paires contradictoires (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`)
  émettent `W0402`.

### Tests — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Compilation conditionnelle — `@cfg` {#conditional-compilation-cfg}

Les conditions empilées sur une déclaration doivent toutes être satisfaites. Une
condition sur une variante de type somme contrôle l’existence de cette
variante. Une condition sur un champ nommé de charge utile contrôle les champs
accessibles aux constructeurs et aux motifs.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Sur macOS, `Data` possède un champ et `Darwin` est disponible. Sur Windows,
`Data` possède également `extra`, et `ArmWindows` est disponible sur AArch64.

`@cfg` ne se limite pas aux déclarations. Il conditionne aussi un **bloc
d’instructions**, une **méthode dans un bloc `implement`**, et peut être lu
comme une **valeur `Bool`** :

```verum
fn tune() {
    // Bloc d’instructions : les blocs exclus ne sont NI compilés NI
    // vérifiés par le typeur, et peuvent donc référencer des noms propres à la plateforme.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Position de valeur : la valeur booléenne du prédicat lui-même.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Un bloc conditionné est une **instruction** et ne produit aucune valeur ; une
suite de blocs `@cfg` ne peut donc pas servir d’expression finale d’une
fonction :

```verum
// INCORRECT — le corps est constitué de deux instructions, donc `pick` renvoie Unit :
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Utilisez des instructions `return` explicites (avec une expression finale de
repli pour les plateformes non listées), ou remontez le prédicat dans une
expression `if` lorsque les branches produisent des valeurs :

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

À l’intérieur des blocs `implement`, conditionnez directement les définitions de
méthodes par plateforme :

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Un corps exclu est supprimé avant la vérification des types ; il peut donc
utiliser des importations et des intrinsèques propres à sa cible. Toute
importation nécessaire uniquement à un bloc conditionné doit porter l’attribut
`@cfg(...)` correspondant.

### Assistants de sérialisation {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Validation {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Documentation {#documentation}

Les commentaires `///` sont désucrés en `@doc("...")`. Attachez `@doc("...")`
explicitement lorsque vous générez de la documentation par programme.

### Extraction de programme {#program-extraction}

```verum
// Extrait une preuve constructive sous forme de code exécutable (cible Verum par défaut).
@extract
public fn double(n: Int) -> Int { n + n }

// Extrait vers Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Lie une spécification vérifiée à un intrinsèque d’exécution sans perdre
// la signature de surface vérifiée par preuve.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Consultez **[Vérification → Extraction de programme](/fr/docs/verification/program-extraction)**
et **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry#program-extraction)**.

## Cibles des attributs {#attribute-targets}

Chaque attribut enregistré précise quelles cibles de l’AST il peut annoter
(fonctions, types, champs, variantes, blocs `implement`, protocoles, modules,
boucles, instructions, expressions, paramètres ou variables statiques).

Le compilateur applique directement les règles de cible :

- Appliquer `@repr(...)` à une fonction est **inconditionnellement rejeté**
  avec `verum check`, `verum verify` et `verum run` :

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Les autres incompatibilités de cible émettent `W0401`
  (`@name is not valid on <target>`), les noms d’attributs inconnus émettent
  `W0400` (ou `W0402` en mode de validation strict), les conflits émettent
  `W0402` et les doublons d’attributs non répétables émettent `W0403`.

Consultez le **[Registre des attributs](/fr/docs/reference/attribute-registry)**
pour connaître les cibles autorisées de chaque attribut.

## Attributs personnalisés {#custom-attributes}

Les gestionnaires à la compilation sont écrits sous forme de déclarations
`meta fn` utilisant les méta-contextes standard (`AstAccess`, `TypeInfo`,
`CompileDiag`, `Hygiene`), et enregistrés avec `@derive_macro("Name")`,
`@tagged_literal("tag")` ou `@interpolation_handler("name")`. Les attributs
indicatifs peuvent également être inspectés directement via
`core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Valide `content` à la compilation et émet des jetons via `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Consultez **[Métaprogrammation](/fr/docs/language/meta/overview)** et
**[Les quatre sortes de macros](/fr/docs/language/meta/macro-kinds)** pour le
modèle complet d’enregistrement et d’expansion.

## Empilement {#stacking}

Plusieurs attributs s’empilent de haut en bas sur une déclaration :

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Le compilateur valide chaque attribut de la pile par rapport à l’élément cible
et vérifie l’absence de conflits et de doublons non répétables.

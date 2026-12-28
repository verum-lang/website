---
sidebar_position: 4
title: "Registre des attributs"
description: "Référence complète des attributs de déclaration de Verum, de leurs cibles valides, arguments et règles de validation."
locale: "fr"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/fr/docs/reference/attribute-registry"
---

# Registre des attributs {#attribute-registry}

Tous les attributs de déclaration standard, organisés par fonction. Chaque tableau indique l’orthographe de l’attribut, ses cibles valides et sa sémantique.

Les attributs de déclaration sont validés par le validateur d’attributs de l’analyseur syntaxique (`crates/verum_fast_parser/src/attr_validation.rs`) et le registre des attributs standard (`crates/verum_types/src/attr/standard.rs`). Chaque attribut de `standard.rs` est reconnu par `attr_validation.rs`, ainsi que les attributs de spécification consommés par le compilateur et le préfixe `@builtin_*`.

:::caution{title="Codes de validation d’attributs et noms non enregistrés"}

Le validateur de l’analyseur syntaxique émet quatre codes de diagnostic sur les attributs de déclaration :

| Code | Signification |
|------|---------------|
| `W0400` | Attribut inconnu (accepté comme avertissement sans effet en mode par défaut). |
| `W0401` | Attribut valide placé sur une cible non prise en charge (par exemple `@inline` sur un champ ou `@value` sur une fonction). |
| `W0402` | Paire d’attributs incompatibles sur un même élément (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), ou attribut inconnu rejeté en mode strict (`allow_unknown = false`). |
| `W0403` | Attribut non répétable dupliqué (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

De plus, `@repr` sur une fonction est inconditionnellement rejeté comme erreur de compilation lors de la validation des cibles du pipeline (`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`, invoquée depuis `phase_type_check`).

**Attributs actuellement non enregistrés (émettent `W0400`) :** les noms suivants sont documentés comme annotations de conception ou non prises en charge et ne sont **pas** enregistrés dans `attr_validation.rs` :

- `@cap` — non pris en charge en tant qu’annotation d’autorisation intégrée (voir [capacités](/fr/docs/stdlib/security/capabilities)).
- `@fuzz` — annotation de harnais de fuzzing VCS (absente de la table d’attributs du compilateur).
- `@requires_runtime` — marqueur non enregistré de dépendance à une fonctionnalité d’exécution (non implémenté ; émet `W0400` dans le code source).
- `@tactic` — les tactiques de preuve sont déclarées via la syntaxe des tactiques plutôt que par un attribut.
- `@vbc_direct_lowering` — marqueur interne d’abaissement, et non un attribut source enregistré.

**Conventions de nommage Verum :** Verum déclare les macros avec `meta fn`, `meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")` et `@interpolation_handler("name")` — qui sont tous enregistrés. Utilisez les orthographes canoniques `@noreturn`, `@offset(N)` et `@ignore`.

:::

## Démarrage rapide {#quick-start}

Combinez `@derive(Clone, PartialEq, Eq)`, `@repr(C)` et `@inline(always)` sur un
enregistrement et une fonction auxiliaire vérifiés par le registre des attributs :

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Dérivation {#derive}

| Attribut | Cible | Résultat |
| --- | --- | --- |
| `@derive(Clone)` | Type valeur nominal | Reconstruit la valeur à l’aide des opérations déclarées de ses composants. |
| `@clone(copy)` | Champ nommé d’un type dérivant `Clone` | Copie exactement la valeur stockée. Requiert `Copy` sur son porteur et préserve le raffinement déclaré du champ. |
| `@derive(PartialEq)` | Type valeur nominal | Génère une comparaison structurelle utilisant les implémentations des champs. |
| `@derive(Eq)` | Type valeur nominal | Génère une comparaison structurelle et requiert `Eq` sur ses composants. |
| `@derive(Hash)` | Type valeur nominal | Hache les champs et le discriminant actif pour les types somme. |
| `@derive(Ord)` | Enregistrement de projet non vide | Génère une comparaison lexicographique. La bibliothèque standard fournit `PartialOrd` via son implémentation générique pour `Ord`. |
| `@derive(Default)` | Enregistrement de projet non vide | Construit l’enregistrement à partir des valeurs par défaut des types de ses champs. |

Une dérivation non prise en charge dans un projet produit `W0507`. Un type nécessitant `Copy`, la sérialisation, l’affichage ou un constructeur nécessite une implémentation explicite du contrat correspondant, sauf s’il est construit via un générateur de dérivation enregistré par un outil. Voir [implémentations de protocoles dérivées](/fr/docs/language/meta/derives).

## Disposition mémoire {#layout}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@repr(C)` | type | Disposition compatible C, sans réordonnancement des champs |
| `@repr(transparent)` | type (un seul champ) | Disposition identique à celle du champ interne |
| `@repr(align(N))` | type | Force l’alignement sur `N` octets |
| `@repr(packed)` | type | Aucun remplissage entre les champs |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | type somme | Sélectionne la largeur du discriminant (les types signés `Int8`..`Int64`, `Byte`, `USize`/`ISize` et les alias en minuscules tels que `u8`..`u64` sont également acceptés) |
| `@align(N)` | type, field | Force l’alignement sur `N` octets |
| `@packed` | type | Supprime le remplissage entre les champs (en conflit avec `@bitfield`) |
| `@bitfield` | type | Déclare un conteneur de champs de bits compacté (en conflit avec `@repr` et `@packed`) |
| `@bits(N)` | field | Spécifie la largeur en bits `N` d’un champ dans un type `@bitfield` |
| `@offset(N)` | field | Spécifie le décalage explicite en bits `N` dans une disposition `@bitfield` clairsemée |
| `@endian(big \| little \| native)` | type, field | Spécifie l’ordre des octets pour les champs de bits multi-octets et la sérialisation |
| `@register_block` | type | Marque un bloc de registres matériels mappé en mémoire |
| `@used` | static, const | Empêche l’élimination de code mort sur le symbole |

La [requête de disposition de type](/fr/docs/language/type-properties) peut dériver la taille et l’alignement d’un type somme contenant des données dans chaque variante pour une représentation unique non signée sur 8, 16 ou 32 bits. Le premier champ commence à la frontière de huit octets suivante.

## Vérification {#verification}

L’attribut `@verify` prend une **stratégie sémantique** — le solveur sous-jacent (adaptateur unique, portefeuille, …) est un détail d’implémentation choisi par le routeur de capacités. Les stratégies sont disposées sur une échelle strictement monotone d’ordinaux ν ; voir **[vérification → vérification graduelle](../verification/gradual-verification.md)** pour l’échelle complète et sa sémantique opérationnelle.

L’ensemble complet admis par la grammaire :

| Attribut | Cibles | Ordinal ν | Sémantique |
|----------|--------|:---------:|------------|
| `@verify(runtime)` | fn, type | 0 | Vérification par assertion à l’exécution uniquement ; aucune preuve formelle |
| `@verify(static)` | fn, type | 1 | Vérification statique au niveau des types uniquement |
| `@verify(fast)` | fn, type | 2 | Optimise pour une vérification rapide (routeur de capacités avec délai réduit) ; peut sacrifier la complétude sur les objectifs difficiles |
| `@verify(complexity_typed)` | fn, type | < ω (n) | Vérification en arithmétique bornée (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀) ; temps polynomial ; budget CI ≤ 30 s. À utiliser pour les protocoles cryptographiques, le temps réel, l’embarqué |
| `@verify(formal)` | fn, type | ω | Vérification SMT complète avec la stratégie par défaut (valeur par défaut recommandée en production) |
| `@verify(proof)` | fn, type | ω + 1 | Bloc de tactique fourni par l’utilisateur ; revérification par le noyau. Domine SMT et admet l’induction. À utiliser pour les théorèmes / lemmes fondamentaux |
| `@verify(thorough)` | fn, type | ω · 2 | Complétude maximale ; course de portefeuille avec délai étendu ; `decreases` / `invariant` / `frame` obligatoires |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + accord inter-solveurs : deux adaptateurs de solveur indépendants doivent tous deux retourner UNSAT ; tout désaccord → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + matérialisation de certificat, revérification par le noyau, export multi-format — requis pour l’export `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | Cohérence opérationnelle faible — certificat α + assertion ε symbolique ; polynomial en `\|P\|·\|φ\|` ; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | Cohérence opérationnelle hybride — certificat α + moniteur ε à l’exécution ; borné par trace ; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | Cohérence opérationnelle stricte — vérification bidirectionnelle α/ε ; simplement exponentielle ; CI ≤ 30 min. À utiliser pour le code critique pour la sûreté exigeant une cohérence opérationnelle complète |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | Mode synthèse — génère un terme satisfaisant la spécification plutôt que de le vérifier ; le routeur de capacités distribue vers un adaptateur capable de synthèse (basé sur SyGuS) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | Marque un énoncé comme un axiome de confiance emprunté à un cadre externe. Signalé par `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | Citation de pont de traduction inter-cadres. |

Plusieurs stratégies peuvent être chaînées (`@verify([proof, static, runtime])`) pour exprimer une *chaîne de repli* de vérification — la première stratégie qui réussit l’emporte ; les stratégies suivantes servent de filet de sécurité pour les obligations que les stratégies précédentes n’ont pas pu décharger. Les chaînes s’écrivent de gauche vers la plus fiable ; l’échelle de stratégies côté noyau impose une monotonie stricte, de sorte que `@verify([runtime, proof])` est rejeté comme chaîne mal formée.

## Sûreté {#safety}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@trusted` | fn | Marque une fonction comme vérifiée sûre malgré des opérations non sûres (suivie par audit) |
| `@unsafe_fn` | fn | Marque une fonction comme nécessitant un contexte non sûr |
| `@must_use` / `@must_use("msg")` | fn, type | Avertit si la valeur de retour n’est pas utilisée |
| `@must_consume` | type | Alias pour `type linear` — la valeur doit être consommée exactement une fois |
| `@must_handle` | type | Type d’erreur/résultat que les appelants doivent traiter |
| `@noescape` | param | Restreint un emprunt de paramètre géré à l’appel synchrone |
| `@unreachable` | match arm, expr | Documente que ce chemin de code est inatteignable |
| `@pure` | fn | Alias d’attribut affirmant l’absence d’effets de bord (préférer le modificateur `pure fn`) |
| `@deterministic_fp` | fn | Sémantique en virgule flottante reproductible au bit près. Verrouille le mode d’arrondi sur arrondi au plus proche pair ; interdit la contraction FMA ; restreint les appels libm à `core.math.ieee754_deterministic`. Par défaut, avertit sur un appelé non déterministe. |
| `@deterministic_fp(strict)` | fn | Mode strict : tout appel à un appelé non `deterministic_fp` est une erreur de compilation plutôt qu’un avertissement. |
| `@constant_time` | fn | Marque un chemin de code cryptographique comme étant en temps constant |

Remarque : le statut de fonction pure utilise canoniquement le modificateur mot-clé **`pure fn`** dans la signature de fonction (suivi par `verum_types::computational_properties` à la compilation sans aucun surcoût à l’exécution), plutôt que `@pure`. Voir **[langage → attributs](/fr/docs/language/attributes)**.

## Extraction de programme {#program-extraction}

Les attributs `@extract*` marquent les preuves constructives et les théorèmes pour l’**extraction de programme** par `verum extract` : le fichier émis contient le *contenu computationnel* de la fonction dans le langage cible choisi. Cela se distingue de `verum export`, qui émet des *certificats de preuve* pour re-vérification par un prouveur externe.

### Grammaire des arguments {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

L’argument nommé `realize=` court-circuite le chemin de synthèse du corps — l’émetteur génère une enveloppe mince qui délègue à la fonction native nommée. Cela préserve la signature de surface vérifiée tout en liant le squelette extrait à une primitive d’exécution écrite à la main (ébauche cryptographique, enveloppe d’intrinsèque, appel système étranger).

### Tableau des attributs {#attribute-table}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@extract` | fn, theorem, lemma, corollary | Extrait en tant que programme exécutable dans la cible par défaut (`verum`). |
| `@extract(<target>)` | idem | Extrait vers `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | idem | Lie la surface vérifiée à la fonction native `fn` au lieu de synthétiser. Cible par défaut = `verum`. |
| `@extract(<target>, realize="fn")` | idem | Cible explicite + liaison native combinées. |
| `@extract_witness` | theorem | Émet uniquement le témoin existentiel d’une preuve d’existence constructive ; l’obligation de preuve est déchargée dans l’échelle de vérification Verum, et non réémise. |
| `@extract_witness(<target>)` | theorem | Idem avec cible explicite. |
| `@extract_witness(realize="fn")` | theorem | Liaison de témoin à une fonction native. |
| `@extract_witness(<target>, realize="fn")` | theorem | Combinaison complète. |
| `@extract_contract` | fn à type de raffinement | Préserve le raffinement comme vérification de contrat à l’exécution dans le code extrait. |
| `@extract_contract(<target>)` | idem | Avec cible explicite. |
| `@extract_contract(realize="fn")` | idem | Enveloppe de contrat liée à une primitive native. |
| `@extract_contract(<target>, realize="fn")` | idem | Combinaison complète. |

Une même déclaration peut porter plusieurs attributs `@extract*` — chacun émet un fichier distinct dans le répertoire de sa cible.

### Chemins de sortie {#output-paths}

`verum extract` écrit un fichier par paire (déclaration, cible) :

| Cible | Chemin | Re-vérifiable par |
|-------|--------|-------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Remplacez le répertoire parent avec `verum extract --output <dir>`.

### Exemples {#examples}

```verum
// Extraction Verum par défaut — re-vérifiable par `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Extraction OCaml avec corps complet.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Extraction du témoin uniquement (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Extraction préservant le contrat à travers une frontière FFI.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Lier une spécification vérifiée à une enveloppe d’intrinsèque d’exécution.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Cible Coq + liaison native combinées.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Déploiement multi-cible d’une même définition vérifiée.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Pour le guide complet — matrice de couverture, piste d’audit, pièges courants et intégration au pipeline de build — voir **[Vérification → Extraction de programme](/fr/docs/verification/program-extraction)**.

Les valeurs par défaut à l’échelle du projet et les surcharges par module résident dans la section `[verify]` de `verum.toml` — voir **[référence → verum.toml](/fr/docs/reference/verum-toml#verify-formal-verification)**.

## FFI et plateforme {#ffi-and-platform}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@extern("C")` | fn, extern block | Liaison C |
| `@extern("C", calling_convention = "X")` | fn | Remplace la convention d’appel |
| `@export` / `@export("C")` | fn | Exporte le symbole pour la FFI |
| `@import(from = "lib", name = "sym")` | fn | Importe un symbole externe |
| `@link(name = "lib", kind = static \| dylib)` | module | Lie une bibliothèque externe |
| `@calling_convention(C \| stdcall \| ...)` | fn | Spécifie la convention d’appel de la fonction |
| `@no_mangle` | fn, static | Préserve le nom du symbole pour l’édition de liens |
| `@link_name("name")` | fn | Remplace le nom de symbole pour l’éditeur de liens |
| `@link_section("name")` | fn | Place le symbole dans une section ELF / Mach-O / PE nommée |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | Transfert de possession à la frontière |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | Possession empruntée ou partagée à travers la frontière |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (par défaut ; ignoré hors Windows) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (sans fenêtre console ; ignoré hors Windows) |

## Cible, distribution et concurrence {#target-dispatch-and-concurrency}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@device(cpu)` | fn | Exécution sur CPU (par défaut) |
| `@device(gpu)` | fn | Achemine via l’abaissement GPU |
| `@kernel` | fn | Marque comme noyau GPU avec sémantique de lancement de noyau |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | Active la différentiation automatique (expérimental) |
| `@thread_local` | static, const | Stockage par thread |
| `@lock_level(level = N)` | type | Déclare le niveau d’ordonnancement des verrous pour la prévention des interblocages |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | Active la détection d’interblocage à l’exécution |
| `@naked` | fn | Omet le prologue et l’épilogue de fonction (trampolines en assembleur uniquement) |
| `@interrupt` | fn | Marque un gestionnaire d’interruption |
| `@intrinsic("name")` | fn | Lie la déclaration à un intrinsèque VBC (Verum Bytecode) fourni par le compilateur |

## Optimisation {#optimisation}

### Mise en ligne {#inlining}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@inline` | fn | Suggère la mise en ligne (le compilateur décide — équivalent à `@inline(suggest)`) |
| `@inline(always)` | fn | Force la mise en ligne à chaque site d’appel |
| `@inline(never)` | fn | Interdit la mise en ligne (pour les chemins d’erreur froids) |
| `@inline(release)` | fn | Met en ligne uniquement en mode release ; traité comme `suggest` en mode debug |
| `@hot` | fn | Marque comme chemin chaud ; biaise l’optimisation / la disposition mémoire (en conflit avec `@cold`) |
| `@cold` | fn | Marque comme chemin froid ; biaise à l’écart (en conflit avec `@hot` et `@inline`) |
| `@likely` | expr, match arm | Indice de prédiction de branchement — branchement probablement pris (en conflit avec `@unlikely`) |
| `@unlikely` | expr, match arm | Indice de prédiction de branchement — branchement probablement non pris (en conflit avec `@likely`) |

### Boucles et vectorisation {#loops-vectorisation}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@unroll(N)` | loop | Déroule la boucle sur `N` itérations (en conflit avec `@no_unroll`) |
| `@unroll(full)` | loop | Déroule entièrement la boucle |
| `@no_unroll` | loop | Empêche le déroulement de la boucle (en conflit avec `@unroll`) |
| `@vectorize` | loop, fn | Active l’auto-vectorisation (par défaut — équivalent à `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | Force la vectorisation ; émet un diagnostic si la boucle ne peut pas être vectorisée |
| `@vectorize(width: N)` | loop, fn | Indice optionnel de largeur SIMD (p. ex. 4, 8, 16) ; orthogonal au mode |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | Alias de vectorisation SIMD pour `@vectorize` |
| `@no_vectorize` | loop, fn | Désactive entièrement la vectorisation (en conflit avec `@vectorize`) |
| `@no_alias` | loop, fn, param | Affirme que les pointeurs ne se recouvrent pas (sans alias) |
| `@ivdep` | loop | Affirme l’absence de dépendances de données inter-itérations |
| `@parallel` | loop | Marque pour une exécution parallèle de la boucle |
| `@reduce(op)` | loop | Déclare un opérateur de réduction (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or`, ou les jetons d’opérateurs correspondants) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | Indice de préchargement en cache ; `locality` est compris entre 0 et 3 (0 = flux continu ; 3 = forte localité temporelle) |
| `@assume(expr)` | stmt, expr | Fournit un prédicat d’hypothèse pour l’optimisation |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | Déclare le motif d’accès pour les optimisations de disposition mémoire / préchargement |

### Génération de code {#code-generation}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | Remplace le niveau d’optimisation |
| `@multiversion` | fn | Émet plusieurs versions pour la distribution selon les fonctionnalités CPU |
| `@cpu_dispatch(features)` | fn | Table de distribution par fonctionnalité cible |
| `@target_cpu("name")` | fn, module | Cible un processeur spécifique (p. ex. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | Active ou désactive des fonctionnalités CPU spécifiques |
| `@black_box` | expr | Barrière d’optimisation empêchant le repliement de constantes à travers une valeur de benchmark |
| `@optimize_barrier` | stmt | Empêche le réordonnancement par le compilateur de part et d’autre d’une instruction |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | Force l’évaluation à la compilation / le repliement de constantes / la propagation de constantes |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | Sémantique en virgule flottante reproductible au bit près — voir [Sûreté](#safety) |

### LTO et édition de liens {#lto-linkage}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@no_lto` | fn, module | Exclut de l’optimisation à l’édition de liens (LTO) |
| `@lto(always)` | fn, module | Force la LTO même dans les builds debug |
| `@lto(thin)` | fn, module | Utilise Thin LTO pour cette unité |
| `@visibility(hidden \| default \| protected)` | fn | Visibilité du symbole |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | Édition de liens fine (`weak` / `linkonce*` / `common` fusionnent les doublons) |
| `@weak` | fn | Raccourci pour `@linkage(weak)` |
| `@noreturn` | fn | La fonction ne retourne jamais (panique, abandonne ou boucle à l’infini) |
| `@section("name")` | fn | Place le symbole dans une section nommée de l’éditeur de liens |

### PGO (optimisation guidée par profil) et contrôle de module {#pgo-profile-guided-optimisation-and-module-control}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@profile(application \| systems \| research)` | module | Déclare le profil de langage du module |
| `@feature(enable: ["..."])` | module | Active les fonctionnalités optionnelles du langage pour le module |
| `@no_implicit_prelude` | module | Désactive les importations implicites du prélude |
| `@frequency(N)` | fn | Nombre attendu d’appels par seconde fourni manuellement lorsqu’aucune donnée PGO n’est disponible |
| `@branch_probability(P)` | expr, match arm | Probabilité de prise de branchement fournie manuellement (`0.0`–`1.0`) |

### Discipline des niveaux {#tier-discipline}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | La fonction ne peut pas s’exécuter dans l’interpréteur VBC de Niveau 0 ; `--tier=interpret` rejette les appels qui l’atteignent |
| `@vbc_direct_lowering` | fn (intrinsic) | Marqueur interne non enregistré (n’est pas un attribut destiné à l’utilisateur ; émet `W0400` dans le code source) |
| `@requires_runtime` | fn | Marqueur non enregistré (non implémenté ; émet `W0400` dans le code source) |

## Tests {#testing}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@test` | fn (sans arguments) | Enregistre comme test unitaire ; réussit ssi la fonction retourne sans paniquer |
| `@property` | fn (paramètres typés) | Test basé sur les propriétés — le harnais fournit des entrées aléatoires (256 par défaut) et réduit (shrink) en cas d’échec. Voir **[Outillage → Tests basés sur les propriétés](/fr/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | Remplace le nombre d’itérations par propriété (entier positif). |
| `@property(seed = 0x…)` | fn | Fixe une graine déterministe unique pour la CI ou la reproduction. |
| `@test_case(args…)` | fn (paramètres positionnels) | Paramètre un test. Répéter l’attribut développe en cas de test distincts acceptant les littéraux `Int`, `Bool`, `Text` et `Float`. |
| `@ignore` / `@ignore("reason")` | fn | Ignore lors des exécutions normales ; réactive avec `--include-ignored` ou `--ignored`. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | Le test ne réussit que s’il panique (en correspondant éventuellement à la sous-chaîne de message). |
| `@bench` / `@bench(group)` | fn | Enregistre comme benchmark — voir **[Outillage → Benchmarking](/fr/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | Marqueur de harnais de fuzzing VCS (non enregistré dans le validateur de l’analyseur syntaxique ; émet `W0400`). |

## Compilation conditionnelle {#conditional-compilation}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@cfg(feature = "X")` | any | Inclut si la fonctionnalité `X` est activée |
| `@cfg(target_os = "X")` | any | Garde de système d’exploitation cible (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | any | Garde d’architecture cible (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | Garde de build debug ou test |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | Combinateurs de prédicats booléens |

## Paramètres, sérialisation et validation {#parameters-serialization-and-validation}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@unused` | param, field, item | Supprime les avertissements de non-utilisation |
| `@must_use` | fn, type | Avertit si le résultat est ignoré |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | Contraintes de validation |
| `@range(min = X, max = Y)` | field | Contrainte d’intervalle numérique |
| `@length(min = N, max = N, exact = N)` | field | Contrainte de longueur de texte ou de collection |
| `@pattern("regex")` | field | Contrainte d’expression régulière |
| `@custom(validator_path)` | type, field | Fonction de validation personnalisée |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | Personnalise la sérialisation |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | Personnalise la désérialisation |
| `@skip_serialize` | field | Exclut le champ de la sérialisation |
| `@skip_deserialize` | field | Exclut le champ de la désérialisation |
| `@rename(name = "...")` | field, variant | Nom sérialisé alternatif |
| `@flatten` | field | Met à plat les champs imbriqués lors de la sérialisation |
| `@default` / `@default(expr)` | field, variant | Valeur par défaut en cas d’absence lors de la désérialisation |
| `@flag("-x")` / `@positional` | field | Marqueurs d’arguments en ligne de commande `ShellRender` |

## Enregistrement dans le méta-système {#meta-system-registration}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@derive_macro("Name")` | `meta fn` | Enregistre un gestionnaire de macro de dérivation personnalisée |
| `@tagged_literal("tag")` | `meta fn` | Enregistre un gestionnaire de littéral étiqueté à la compilation (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | Enregistre un gestionnaire sûr d’interpolation de chaîne (`name"..."`) |
| `@const_eval` | fn | Force l’évaluation à la compilation |
| `@llvm_only` | fn | Ne peut pas s’exécuter dans l’interpréteur VBC |

## Documentation {#documentation}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@doc("...")` | any (répétable) | Commentaire de documentation (`///` est désucré en `@doc`) |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | Marque l’élément comme obsolète |
| `@experimental` | any | Marque l’API comme expérimentale / instable |
| `@todo` / `@todo("...")` | any (répétable) | Marque une implémentation incomplète |

## Protocoles et divers {#protocols-and-miscellaneous}

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@std` / `@std(Group)` | fn | Fourniture automatique du contexte standard |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | Spécialisation d’implémentation de protocole |
| `@marker` | protocol | Marque le protocole comme un protocole marqueur (sans méthodes) |
| `@auto` | protocol | Auto-implémente le protocole pour les types éligibles |
| `@sealed` | protocol, type | Empêche les implémentations ou extensions externes |
| `@prototype` | fn, module | Active l’inférence de type relâchée pour le prototypage rapide |
| `@internal` | any | Interne uniquement (exclu de la documentation générée) |
| `@universe_poly` | fn, type | Marque la déclaration comme polymorphe en univers |
| `@sync_cleanup` | type | Sémantique de nettoyage synchrone |
| `@cap(name = "X", domain = "Y")` | fn | Non enregistré / non pris en charge en tant qu’annotation d’autorisation intégrée ; voir [limites des capacités](/fr/docs/stdlib/security/capabilities). |

## Suppression et promotion d’avertissements (lint) {#lint-suppression-promotion}

Surcharges de sévérité dans le code source pour `verum lint`. Le premier argument est le nom de la règle (correspondant aux clés de `[lint.severity]`) ; `reason = "..."` est facultatif et recommandé.

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@allow("rule", reason = "...")` | any (répétable) | Supprime les diagnostics de la règle nommée dans la portée de l’élément |
| `@deny("rule")` | any (répétable) | Force la règle nommée en **erreur** dans la portée de l’élément |
| `@warn("rule")` | any (répétable) | Force la règle nommée en **avertissement** |

Exemples :

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

En cas de chevauchement, la suppression la plus spécifique (la plus petite portée source) l’emporte ; les attributs dans le code source prévalent toujours sur `[lint.severity]` et les options en ligne de commande.
Voir **[Référence → Configuration du linter → pile de priorité](/fr/docs/reference/lint-configuration#precedence-stack)**.

## Attributs consultatifs Diakrisis {#diakrisis-advisory-attributes}

Ces attributs annotent les fonctions, théorèmes et types selon les axes fondationnels de Diakrisis. Ils sont *consultatifs* — le compilateur les accepte sans distribution figée en dur, et l’analyse sémantique réside dans `core/meta/diakrisis_attrs.vr` afin que l’outillage en aval (audit, IDE, échelles de vérification) puisse les inspecter.

Notez qu’ici `@effect(<kind>)` est un classifieur consultatif Diakrisis — il est distinct des **propriétés computationnelles** inférées par Verum (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) et des **contextes** d’exécution (`using [...]`).

| Attribut | Cibles | Sémantique |
|----------|--------|------------|
| `@effect(<kind>)` | fn, theorem | Classifieur consultatif Diakrisis. Sortes : `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | Niveau (∞,∞)-catégoriel : entier \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | Coordonnée de point fixe ε + budget d’approximation en profondeur finie. |
| `@ludic_design` | type, value | Marque une valeur comme un dessein ludique (arbre de preuve évalué paresseusement). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | Borne du nombre d’étapes d’élimination des coupures (1000 par défaut). |

Exemples :

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Lecture des attributs consultatifs {#reading-advisory-attributes}

Lisez le nom et la portée source via `Attribute.name()` et `Attribute.span()`. `first_arg()` et `get_arg(index)` empruntent les arguments dans l’ordre du code source. Un argument manquant, un indice négatif ou un indice hors limites retourne `Maybe.None`. `AttributeArg.is_named()` distingue les arguments nommés des arguments positionnels. `has_name(name)`, `as_ident()`, `as_string()` et `as_int()` vérifient le nom de l’argument et sa sorte de valeur.

`get_named_arg(name)` emprunte le premier argument correspondant. `named_args()` et `positional_args()` conservent l’ordre du code source, doublons inclus. `as_key_values()` retourne des noms possédés et des valeurs empruntées ; `into_key_values()` consomme l’attribut pour produire des paires clé-valeur possédées. Les deux préservent les noms dupliqués et omettent les entrées positionnelles.

`as_ident_list()` copie les valeurs d’identifiants depuis les arguments positionnels et nommés dans l’ordre du code source, en ignorant les littéraux de chaîne et les nombres.

Les analyseurs consultatifs dans `core.meta.diakrisis_attrs` (`parse_effect_attr`, `parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`, `parse_cut_elimination`) conservent la portée source fournie. Par exemple, un identifiant `ExN` passé à `parse_effect_attr` produit `DiakrisisEffectKind.Exception`, tandis qu’un littéral de chaîne ayant la même orthographe produit `Maybe.None`. Lisez les valeurs validées avec `kind()`, `level()`, `epsilon()` et `depth()`, ou `bound()`.

## Attributs personnalisés {#custom-attributes}

Les gestionnaires de compilation définis par l’utilisateur s’écrivent avec `meta fn` et s’enregistrent avec `@derive_macro("Name")`, `@tagged_literal("tag")` ou `@interpolation_handler("name")` (voir **[Langage → métaprogrammation](/fr/docs/language/meta/overview)**). Les classifieurs consultatifs peuvent également être analysés directement à partir de valeurs `Attribute` à l’aide de `core.meta.attribute`, tout comme le fait `core.meta.diakrisis_attrs`.

## Voir aussi {#see-also}

- **[Langage → attributs](/fr/docs/language/attributes)** — guide au niveau de l’utilisation.
- **[Langage → métaprogrammation](/fr/docs/language/meta/overview)** — écriture de méta-fonctions et de gestionnaires.
- **[Référence → méta-fonctions](/fr/docs/reference/meta-functions)** — fonctions `@name(...)` en position d’expression.
- **[Référence → grammaire](/fr/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — productions grammaticales des attributs.

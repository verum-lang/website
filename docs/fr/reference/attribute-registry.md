---
sidebar_position: 4
title: Registre des attributs
description: "Documentation Verum : Registre des attributs."
locale: "fr"
canonicalId: "reference/attribute-registry"
canonicalSha256: "684481ebfec38ec2"
slug: "/fr/docs/reference/attribute-registry"
---

# Registre des attributs {#attribute-registry}

Tous les attributs standard, organisés par usage. Chaque ligne indique
l’attribut, ses cibles valides et sa sémantique en une ligne.

:::caution{title="Vingt-quatre d’entre eux n’existent pas encore"}
Vérifié en soumettant chaque attribut documenté au
compilateur, un fichier par attribut, avec `@zzq_control_absent` et
`@inline` comme témoins dans la même exécution :

    92 documented attributes tested
    24 report `warning<W0400>: unknown attribute`

Ils sont également absents de la table des attributs standard du compilateur,
de sorte que rien nulle part ne les implémente :

`@access_pattern` `@autopoietic` `@bit_offset` `@branch_probability`
`@cap` `@cpu_dispatch` `@cut_elimination` `@device` `@effect`
`@extract` `@extract_contract` `@extract_witness` `@frequency` `@fuzz`
`@infinity_category` `@lto` `@ludic_design` `@meta_macro` `@no_lto`
`@no_return` `@reduce` `@requires_runtime` `@tactic`
`@vbc_direct_lowering`

Un attribut inconnu est un **avertissement**, et non une erreur, donc en écrire un constitue une
non-opération silencieuse : le code compile et l’attribut ne fait rien. Cela
importe surtout pour `@cap` — voir la note sur les
[capacités](/fr/docs/stdlib/security/capabilities).

### Couverture des attributs {#attribute-coverage}

L’exécution ci-dessus a testé les 92 attributs de CETTE page. En la répétant sur
chaque bloc ```verum du site — 145 attributs, un fichier sonde chacun,
avec `@zzq_control_nonsense` dans chaque fichier afin qu’une sonde morte soit visible par
son nom plutôt que comme un zéro silencieux — on obtient **77 avertissements**, dont 47 sont
écrits en position d’attribut (les 30 autres sont des appels de méta-fonctions comme
`@stringify(x)`, qui ne sont pas des attributs et dont on attend qu’ils avertissent s’ils sont
appliqués comme tels). Onze des 47 sont déjà nommés ci-dessus ; les
36 restants apparaissent sur des pages qui ne donnent aucun avertissement au lecteur :

`@admissibility_certificate` `@arch_corpus` `@assign_to`
`@bridge_encoding` `@bridge_foundation` `@bridge_tier`
`@context_adaptive_literal` `@corecursive` `@current_location`
`@declarative` `@deterministic` `@display` `@generated_for_shape`
`@grad` `@interpolation_handler` `@lift` `@meta` `@mtac`
`@mtac_decision` `@plan` `@println` `@proc_macro`
`@proc_macro_attribute` `@proc_macro_derive` `@repeat`
`@retracted_as_of` `@runtime` `@serde` `@specialise_for`
`@suffixed_literal` `@suppress` `@tactic_provider` `@tag` `@theorem`
`@traced` `@trigger`

Un groupe dans cette liste n’est pas un ensemble d’attributs manquants mais un
vocabulaire emprunté. `@proc_macro`, `@proc_macro_derive`,
`@proc_macro_attribute` et `@declarative` sont les mots de Rust pour
déclarer une macro. Verum en déclare une avec le **modificateur `meta`**, et
cela fonctionne aujourd’hui :

```verum
meta fn twice(x: Int) -> Int { x + x }      // compile sans erreur
```

`grammar/verum.ebnf` le dit en toutes lettres — « User-defined macros
(declared with `meta`) » — et ne possède aucune production `proc_macro`. Le
seul `proc_macro_*` dans l’arborescence est une macro de dérivation **Rust** à l’intérieur de la
crate de liaisons LLVM.

`@repr` a été la seule sonde que le témoin a marquée comme non testée : sur une fonction,
c’est une erreur de cible, qui interrompt avant la vérification d’attribut inconnu. Exécuté
à nouveau sur un type — là où il appartient — le témoin se déclenche et `@repr(C)`
n’avertit de rien, donc il est reconnu. 145 testés, aucun laissé non testé.

Treize autres étaient inconnus jusqu’au même jour pour une raison différente :
ils étaient enregistrés mais absents de la propre liste de l’analyseur syntaxique, de sorte que le
compilateur les qualifiait d’inconnus alors que le registre les connaissait. Ceux-là fonctionnent
désormais (`@trusted`, `@linkage`, `@section`, `@ownership`, `@visibility`,
`@weak` et sept autres), et `make check-parser-attrs` empêche les deux
listes de diverger à nouveau.
:::

## Dérivation {#derive}

| Attribut | Cible | Résultat |
| --- | --- | --- |
| `@derive(Clone)` | Type valeur nominal | Reconstruit la valeur à l’aide des opérations déclarées de ses composants. |
| `@clone(copy)` | Champ nommé d’un type dérivant `Clone` | Copie exactement la valeur stockée. Requiert `Copy` sur son porteur et préserve le raffinement déclaré du champ. |
| `@derive(PartialEq)` | Type valeur nominal | Génère une comparaison structurelle utilisant les implémentations des champs. |
| `@derive(Eq)` | Type valeur nominal | Génère une comparaison structurelle et requiert `Eq` sur ses composants. |
| `@derive(Hash)` | Type valeur nominal | Hache les champs ainsi que le discriminant actif pour les types somme. |
| `@derive(Ord)` | Enregistrement de projet non vide | Génère une comparaison lexicographique. La bibliothèque standard fournit `PartialOrd` via son implémentation générique pour `Ord`. |
| `@derive(Default)` | Enregistrement de projet non vide | Construit l’enregistrement à partir des valeurs par défaut des types de ses champs. |

Une dérivation non prise en charge dans un projet produit `W0507`. Un type nécessitant `Copy`, la sérialisation, l’affichage ou un constructeur (*builder*) requiert une implémentation explicite du contrat correspondant. Voir les [exemples de dérivation](/fr/docs/language/meta/derives).

## Disposition {#layout}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@repr(C)` | type | disposition compatible C, sans réordonnancement |
| `@repr(transparent)` | type (un seul champ) | disposition identique au type interne |
| `@repr(align(N))` | type | force l’alignement à N |
| `@repr(packed)` | type | aucun remplissage (*padding*) entre les champs |
| `@repr(u8)`, `@repr(u16)`, `@repr(u32)`, `@repr(u64)` | type somme | Sélectionne la largeur du discriminant. |

La [requête de disposition de type](/fr/docs/language/type-properties) permet de dériver la taille et l’alignement d’un type somme comportant des données dans chaque variante pour une représentation unique non signée sur 8, 16 ou 32 bits. Le premier champ commence à la prochaine frontière de huit octets.

## Vérification {#verification}

L’attribut `@verify` prend une **stratégie sémantique** — le solveur sous-jacent
(adaptateur unique, portefeuille, …) est un détail d’implémentation choisi
par le routeur de capacités. Les stratégies sont disposées sur une échelle
d’ordinaux ν strictement monotone ; voir
**[Vérification → Vérification graduelle](../verification/gradual-verification.md)**
pour l’échelle complète et sa sémantique opérationnelle.

L’ensemble complet admis par la grammaire :

| Attribut | Cibles | ν-ordinal | Sémantique |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)`           | fn, type | 0          | vérification d’assertion à l’exécution uniquement ; aucune preuve formelle |
| `@verify(static)`            | fn, type | 1          | vérification statique au niveau des types uniquement |
| `@verify(fast)`              | fn, type | 2          | optimise pour une vérification rapide (routeur de capacités avec délai réduit) ; peut sacrifier la complétude sur les buts difficiles |
| `@verify(complexity_typed)`  | fn, type | < ω (n)    | vérification en arithmétique bornée (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀) ; temps polynomial ; budget CI ≤ 30 s. À utiliser pour les protocoles cryptographiques, le temps réel, l’embarqué |
| `@verify(formal)`            | fn, type | ω          | vérification SMT complète avec la stratégie par défaut (valeur par défaut recommandée en production) |
| `@verify(proof)`             | fn, type | ω + 1      | bloc de tactiques fourni par l’utilisateur ; revérifié par le noyau. Domine le SMT et admet l’induction. À utiliser pour les théorèmes / lemmes fondamentaux |
| `@verify(thorough)`          | fn, type | ω · 2      | complétude maximale ; course de portefeuille avec délai étendu ; `decreases` / `invariant` / `frame` obligatoires |
| `@verify(reliable)`          | fn, type | ω · 2 + 1  | `thorough` + accord inter-solveurs : deux adaptateurs de solveurs indépendants doivent tous deux retourner UNSAT ; tout désaccord → UNKNOWN |
| `@verify(certified)`         | fn, type | ω · 2 + 2  | `reliable` + matérialisation de certificat, revérification par le noyau, export multi-format — requis pour l’export `.verum-cert` (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)`   | fn, type | ω · 2 + 3  | cohérence opérationnelle faible — α-cert + ε-assertion symbolique ; polynomial en `\|P\|·\|φ\|` ; CI ≤ 60 s |
| `@verify(coherent_runtime)`  | fn, type | ω · 2 + 4  | cohérence opérationnelle hybride — α-cert + moniteur ε à l’exécution ; borné par trace ; CI ≤ 5 min |
| `@verify(coherent)`          | fn, type | ω · 2 + 5  | cohérence opérationnelle stricte — vérification bidirectionnelle α/ε ; simplement exponentielle ; CI ≤ 30 min. À utiliser pour le code critique de sûreté exigeant une cohérence opérationnelle complète |
| `@verify(synthesize)`        | fn, type | ≤ ω · 3 + 1 | mode synthèse — génère un terme satisfaisant la spécification plutôt que de le vérifier ; le routeur de capacités distribue vers un adaptateur capable de synthèse (basé sur SyGuS) |
| `@verify(assume)`            | fn, type | —          | échappatoire — faire confiance au programmeur ; **aucune vérification n’est effectuée**. Hors échelle ; à n’utiliser que lorsque l’obligation est établie par des moyens extérieurs au pipeline de vérification (revue manuelle, outillage externe, axiome fondamental). Suivi d’audit via `verum audit --assumptions` |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | Marque un énoncé comme un axiome de confiance emprunté à un cadre externe. `name` est l’identifiant du cadre (syntaxe d’identifiant) ; la chaîne est une citation lisible par l’humain (article / URL / section). Mis en évidence par `verum audit --framework-axioms` pour la revue de la chaîne logistique. |

Plusieurs stratégies peuvent être enchaînées (`@verify([proof, static, runtime])`)
pour exprimer une *chaîne de repli* de vérification — la première stratégie qui réussit
l’emporte ; les stratégies suivantes servent de filet de sécurité pour les obligations
que les précédentes n’ont pas pu décharger. Les chaînes s’écrivent
de gauche à droite vers le plus fiable ; l’échelle de stratégies côté noyau impose une
monotonie stricte, de sorte que `@verify([runtime, proof])` est rejeté comme une
chaîne mal formée (le repli à l’exécution ne peut jamais renforcer une preuve).

## Sûreté {#safety}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@trusted` | fn | marque la fonction comme vérifiée sûre malgré des opérations non sûres (suivie à l’audit) |
| `@unsafe_fn` | fn | marque la fonction comme nécessitant un contexte `unsafe` |
| `@must_use` | fn, type, param | avertit si la valeur de retour n’est pas utilisée |
| `@unreachable` | match arm, expr | documente que ce chemin de code est inaccessible |
| `@deterministic_fp` | fn | sémantique en virgule flottante reproductible au bit près. Verrouille le mode d’arrondi sur *round-to-nearest-even* ; interdit la contraction FMA (la génération de code émet mul+add séparés même sur les cibles compatibles FMA) ; restreint les appels libm à `core.math.ieee754_deterministic` (transcendantales correctement arrondies dérivées de CORE-MATH). Par défaut, avertit sur les appelés non déterministes (facilite l’adoption incrémentale). |
| `@deterministic_fp(strict)` | fn | mode strict : tout appel à une fonction non déterministe en virgule flottante est une erreur à la compilation plutôt qu’un avertissement. Requis pour les chemins de consensus, la dynamique lindbladienne par pas CPTP et la génération de traces STARK. |

Remarque : le statut de fonction pure utilise la forme de mot-clé **`pure fn`** dans la
signature de fonction (vérifiée par `verum_types::computational_properties`
comme une propriété à la compilation de 0 ns), et non un attribut. Voir
**[Langage → Attributs](/fr/docs/language/attributes)** pour la
syntaxe canonique.

## Extraction de programmes {#program-extraction}

Les attributs `@extract*` marquent les preuves constructives et les théorèmes pour
l’**extraction de programmes** par `verum extract` : le fichier émis contient
le *contenu computationnel* de la fonction dans le langage cible choisi.
Cela diffère de `verum export`, qui émet des *certificats de preuve*
destinés à être revérifiés par un prouveur externe.

### Grammaire des arguments {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

L’argument nommé `realize=` court-circuite le chemin de synthèse du corps —
l’émetteur génère une fine enveloppe qui délègue à la fonction native
nommée. Cela préserve la signature de surface vérifiée
tout en liant l’ossature extraite à une primitive d’exécution écrite à la main
(stub cryptographique, enveloppe d’intrinsèque, appel système étranger).

### Tableau des attributs {#attribute-table}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | extrait comme programme exécutable dans la cible par défaut (`verum`). |
| `@extract(<target>)` | idem | extrait vers `verum` \| `ocaml` \| `lean` \| `coq`. |
| `@extract(realize="fn")` | idem | lie la surface vérifiée à la fonction native `fn` au lieu de synthétiser. Cible par défaut = `verum`. |
| `@extract(<target>, realize="fn")` | idem | cible explicite + liaison native combinées. |
| `@extract_witness` | theorem | n’émet que le témoin existentiel d’une preuve d’existence constructive ; l’obligation de preuve est déchargée dans l’échelle de vérification Verum, sans être réémise. |
| `@extract_witness(<target>)` | theorem | idem avec cible explicite. |
| `@extract_witness(realize="fn")` | theorem | liaison de témoin vers une fonction native. |
| `@extract_witness(<target>, realize="fn")` | theorem | combinaison complète. |
| `@extract_contract` | fn à type de raffinement | préserve le raffinement comme vérification de contrat à l’exécution dans le code extrait. |
| `@extract_contract(<target>)` | idem | avec cible explicite. |
| `@extract_contract(realize="fn")` | idem | enveloppe de contrat liée à une primitive native. |
| `@extract_contract(<target>, realize="fn")` | idem | combinaison complète. |

Une même déclaration peut porter plusieurs attributs `@extract*` —
chacun émet un fichier distinct dans le répertoire de sa cible.

### Chemins de sortie {#output-paths}

`verum extract` écrit un fichier par paire (déclaration, cible) :

| Cible | Chemin | Revérifiable par |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Remplacez le répertoire parent avec `verum extract --output <dir>`.

### Exemples {#examples}

```verum
// Extraction Verum par défaut — revérifiable par `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Extraction OCaml avec corps complet.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Extraction du témoin uniquement (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    where (Int { result * result <= n })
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

// Déploiement multi-cibles d’une même définition vérifiée.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Pour le guide complet — matrice de couverture, piste d’audit, pièges
courants, intégration au pipeline de compilation — voir
**[Vérification → Extraction de programmes](/fr/docs/verification/program-extraction)**.

Les valeurs par défaut au niveau du projet et les surcharges par module résident dans la section `[verify]`
de `verum.toml` — voir **[Référence → verum.toml](/fr/docs/reference/verum-toml#verify-formal-verification)**.

## FFI {#ffi}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | liaison C |
| `@extern("C", calling_convention = "X")` | fn | surcharge la convention d’appel |
| `@ownership(transfer_to = "caller" \| "callee")` | élément ffi | transfert de propriété à la frontière |
| `@ownership(borrow = [...])` | élément ffi | les paramètres sont empruntés, non transférés |

## Cible et aiguillage {#target-dispatch}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@device(cpu)` | fn | exécution sur CPU (par défaut, généralement implicite) |
| `@device(gpu)` | fn | routage via le pipeline GPU MLIR — déclenche `VbcToMlirGpuLowering` en Phase 7 |
| `@kernel` | fn | marque comme noyau GPU (implique `@device(gpu)`) avec sémantique de lancement de noyau |
| `@differentiable` | fn | synthétise un compagnon VJP lors de la différentiation automatique en Phase 4a |
| `@thread_local` | static | stockage par fil d’exécution (*thread*) |
| `@naked` | fn | sans prologue / épilogue (trampolines assembleur uniquement) |
| `@intrinsic("name")` | fn | primitive fournie par le compilateur (déclaration anticipée) |

## Optimisation {#optimisation}

### Mise en ligne (inlining) {#inlining}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@inline`            | fn | suggère l’inlining (le compilateur décide — équivalent à `@inline(suggest)`) |
| `@inline(always)`    | fn | force l’inlining à chaque site d’appel |
| `@inline(never)`     | fn | interdit l’inlining (par ex. pour les chemins d’erreur froids) |
| `@inline(release)`   | fn | met en ligne uniquement dans les compilations release ; traité comme `suggest` en debug |
| `@hot`               | fn | marque comme chemin chaud ; oriente l’optimisation / la disposition |
| `@cold`              | fn | marque comme chemin froid ; oriente à l’écart |
| `@likely`            | branche | indice de prédiction de branchement — probablement pris |
| `@unlikely`          | branche | indice de prédiction de branchement — probablement non pris |

### Boucles et vectorisation {#loops-vectorisation}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@unroll`             | boucle | la forme nue demande un déroulage complet — équivalent à `@unroll(full)` |
| `@unroll(N)`          | boucle | déroule exactement `N` itérations |
| `@unroll(full)`       | boucle | déroule complètement la boucle |
| `@no_unroll`          | boucle | empêche le déroulage de boucle |
| `@vectorize`          | boucle | active l’auto-vectorisation (par défaut — équivalent à `@vectorize(auto)`) |
| `@vectorize(force)`   | boucle | force la vectorisation ; émet un diagnostic si la boucle ne peut pas être vectorisée |
| `@simd(prefer)`       | boucle | tente la vectorisation, se replie sur le scalaire si ce serait non sûr |
| `@simd(never)` / `@no_vectorize` | boucle | désactive entièrement la vectorisation |
| `@vectorize(width: N)` | boucle | indice optionnel de largeur (par ex. 4, 8, 16) ; orthogonal au mode |
| `@no_alias`           | boucle | affirme que les pointeurs dans le corps de la boucle ne se recouvrent pas (*no aliasing*) |
| `@ivdep`              | boucle | affirme l’absence de dépendances de données inter-itérations (indice de style Intel) |
| `@parallel`           | boucle | marque pour l’auto-parallélisation |
| `@reduce(op)`         | boucle | déclare un opérateur de réduction (`add` / `multiply` / `min` / `max` / `bitand` / `bitor` / `bitxor` / `and` / `or` ; la forme opérateur `+` / `*` / `&` / `|` / `^` / `&&` / `||` s’analyse vers la même variante) |
| `@prefetch(read \| write, locality: N)` | expr | indice de préchargement en cache ; `locality` vaut 0–3 (0 = flux / aucune localité temporelle ; 3 = forte localité temporelle) |
| `@access_pattern(sequential \| random \| streaming)` | champ, expr | déclare le motif d’accès pour les optimisations de disposition / préchargement |

### Génération de code {#code-generation}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn | surcharge le niveau global d’optimisation pour cette fonction |
| `@multiversion`         | fn | émet plusieurs versions pour la sélection dynamique de fonctionnalités CPU |
| `@cpu_dispatch(features)` | fn | table de distribution par fonctionnalité cible |
| `@target_cpu("name")`   | fn, module | force un CPU cible spécifique (par ex. `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | active / désactive des fonctionnalités CPU spécifiques |
| `@black_box`            | fn, expr | barrière d’optimisation — empêche le repliement de constantes à travers la valeur |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | force respectivement l’évaluation à la compilation / le repliement avec optimisation / la propagation agressive |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | sémantique en virgule flottante reproductible au bit près — voir [Sûreté](#safety) |

### LTO et édition de liens {#lto-linkage}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@no_lto`              | fn, module | exclut de l’optimisation au moment de l’édition de liens (LTO) |
| `@lto(always)`         | fn, module | force la LTO même dans les compilations debug |
| `@lto(thin)`           | fn, module | utilise Thin LTO pour cette unité |
| `@visibility(hidden \| default \| protected)` | fn, static | visibilité du symbole |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn, static | liaison fine. `weak` / `linkonce*` / `common` admettent plusieurs définitions (fusionnées par l’éditeur de liens) ; les autres exigent une définition unique. |
| `@weak`                | fn, static | raccourci pour `@linkage(weak)` |
| `@naked`               | fn | n’émet aucun prologue / épilogue (contrôle au niveau assembleur) |
| `@used`                | fn, static | conserve le symbole même s’il semble non référencé |
| `@no_return`           | fn | la fonction ne retourne jamais (déclenche un `panic` / interrompt / boucle indéfiniment) |
| `@link_section("name")` | fn, static | place dans une section ELF / Mach-O / PE nommée |
| `@no_mangle`           | fn, static | désactive la décoration de nom (*name mangling*) |
| `@link_name("name")`   | fn, static | surcharge le nom utilisé par l’éditeur de liens |

### PGO (optimisation guidée par profil) {#pgo-profile-guided-optimisation}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@profile`                   | fn | marque pour le profilage (la passe d’instrumentation collecte les compteurs) |
| `@profile("name")`           | fn | profile dans un compartiment nommé (sépare les rapports chauds / froids) |
| `@frequency(N)`              | fn | nombre attendu d’appels par seconde fourni manuellement ; l’optimiseur le traite comme un oracle lorsqu’aucune donnée PGO n’est disponible |
| `@branch_probability(P)`     | branche | probabilité de prise de branchement fournie manuellement (`0.0`–`1.0`) |

### Disposition mémoire {#memory-layout}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@align(N)`            | type, champ | force l’alignement à `N` octets |
| `@bit_offset(N)` / `@bits(N)` | champ de bits | placement / largeur au niveau du bit |
| `@endian(little \| big)` | type, champ | ordre des octets pour la sérialisation |
| `@section(idx)`        | static | place dans un indice de section d’éditeur de liens non par défaut |
| `@register_block` / `@register_offset(N)` | type | disposition d’E/S mappée en mémoire |
| `@bitfield`            | type | déclare un enregistrement de champs de bits compact (*packed*) |

### Discipline des niveaux {#tier-discipline}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@vbc_direct_lowering` | fn (intrinsèque) | La fonction intrinsèque s’abaisse directement vers un opcode VBC sans cadre d’appel ordinaire. Utilisé sur les primitives de temps / CPU / veille dans `core/intrinsics/runtime/` ; les utilisateurs ne doivent pas appliquer cet attribut manuellement. |
| `@llvm_only`           | fn | la fonction ne peut pas s’exécuter dans l’interpréteur VBC (Niveau 0). Le compilateur rejette les exécutions `--tier=interpret` qui atteignent cette fonction. |
| `@requires_runtime`    | fn | déclare une dépendance envers une fonctionnalité d’exécution spécifique (par ex. moteur asynchrone, exécution GPU) ; l’absence de fourniture produit un diagnostic typé au moment de l’édition de liens. |

## Tests {#testing}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@test` | fn (sans arguments) | enregistre comme test unitaire ; réussit ssi la fonction retourne sans déclencher `panic` |
| `@property` | fn (paramètres typés) | test basé sur les propriétés (*property-based test*) — le harnais fournit N entrées aléatoires par invocation (100 par défaut) et effectue une réduction intégrée (*shrinking*) en cas d’échec. Voir **[Outillage → Tests basés sur les propriétés](/fr/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | surcharge le nombre d’itérations par propriété (entier positif). |
| `@property(seed = 0x…)` | fn | fixe une graine déterministe unique — utile pour la CI et pour reproduire un échec précis. |
| `@test_case(args…)` | fn (paramètres positionnels) | paramètre un test. Répéter l’attribut déploie la fonction en `fn_name[0]`, `fn_name[1]`, … Chaque cas s’exécute comme une entrée de test distincte. Les arguments acceptent des littéraux `Int`, `Bool`, `Text`, `Float` (ainsi que leurs formes négatives). |
| `@ignore` / `@ignored` | fn | ignore lors des exécutions normales. Apparaît dans `--format pretty` avec `… ignored`. Réactivable avec `--include-ignored` (tous) ou `--ignored` (uniquement les ignorés). |
| `@bench` | fn | enregistre comme benchmark — voir **[Outillage → Benchmarking](/fr/docs/tooling/testing#benchmarking)** pour les options du harnais (`--warm-up-time`, `--measurement-time`, références, etc.). |
| `@bench(group)` | fn | associe le benchmark à un groupe nommé (affiché dans le rapport et préservé dans la sortie JSON/CSV). |
| `@fuzz` | fn | enregistre comme cible de fuzzing (infrastructure de fuzzing VCS — distincte du PBT). |

## Compilation conditionnelle {#conditional-compilation}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | tout | inclut si la fonctionnalité X est activée |
| `@cfg(target_os = "X")` | tout | garde sur le système d’exploitation |
| `@cfg(target_arch = "X")` | tout | garde sur l’architecture |
| `@cfg(debug_assertions)` | tout | uniquement en mode debug |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | tout | compose les conditions |

## Paramètres et champs {#parameters-fields}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@unused` | param | supprime les avertissements de paramètre inutilisé |
| `@must_use` | fn, type, champ | avertit si le résultat est ignoré |
| `@validate(min = X, max = Y)` | champ | dérive un raffinement |
| `@validate(matches = rx#"...")` | champ | validation par expression régulière |
| `@serialize(rename = "...", skip, skip_if_null)` | champ | contrôle de la sérialisation |
| `@deserialize(default, alias = "...")` | champ | contrôle de la désérialisation |

## Méta {#meta}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@const expr` | expr | force l’évaluation à la compilation |
| `@meta_macro` | meta fn | expose comme une macro appelable `@name(...)` |
| `@tactic` | meta fn | expose comme une tactique de preuve |
| `@llvm_only` | fn | ne peut pas s’exécuter dans l’interpréteur VBC |
| `@requires_runtime` | fn | nécessite une fonctionnalité d’exécution spécifique |

## Documentation {#documentation}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@doc("...")` | tout | commentaire de documentation |
| `@doc(hidden)` | tout | exclut de la documentation générée |
| `@deprecated(since = "...", note = "...")` | tout | marque comme obsolète |

## Divers {#miscellaneous}

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@std` | tout | marqueur de la bibliothèque standard |
| `@internal` | tout | usage interne uniquement (ignoré par `verum doc`) |
| `@specialize` | impl | instance de spécialisation |
| `@universe_poly` | fn, type | active le polymorphisme d’univers |
| `@cap(name = "X", domain = "Y")` | fn | Non pris en charge en tant qu’annotation d’autorisation intégrée ; voir [limitations des capacités](/fr/docs/stdlib/security/capabilities). |

## Suppression / promotion de lints {#lint-suppression-promotion}

Surcharges de sévérité directement dans le code source pour `verum lint`. Le premier argument est le
nom de règle en **littéral de chaîne** (en kebab-case, correspond exactement aux clés
`[lint.severity]`) ; `reason = "..."` est optionnel aujourd’hui mais recommandé.

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | fn, type, theorem/lemma/corollary, axiom, niveau module | supprime les diagnostics de la règle nommée pour tout ce qui se trouve dans l’étendue source de l’élément |
| `@deny("rule")` | idem | force la règle au niveau **erreur** pour tout ce qui se trouve dans l’étendue de l’élément |
| `@warn("rule")` | idem | force la règle au niveau **avertissement** |

Exemples :

```verum
@allow("redundant-refinement", reason = "conservé pour la documentation")
type Always is Int{ true };

@deny("todo-in-code")
public fn release_critical() { … }

@warn("deprecated-syntax")
fn experimental() { … }
```

La suppression la plus spécifique (la plus petite étendue source) l’emporte en cas de chevauchement ;
les attributs dans le code source priment toujours sur `[lint.severity]` et les options en ligne de commande.
Voir **[Référence → Configuration des lints → pile de priorité](/fr/docs/reference/lint-configuration#precedence-stack)**.

## Attributs consultatifs Diakrisis Partie B {#diakrisis-part-b-advisory-attributes}

Ces attributs annotent des fonctions / théorèmes / types selon les axes
fondationnels de Diakrisis. Ils sont *consultatifs* — le compilateur ne s’appuie pas
dessus pour le dispatch ; ils sont validés par des méta-fonctions dans
`core/meta/diakrisis_attrs.vr` et exposés aux outils en aval
(audit, IDE, futures échelles de vérification) sans alourdir la grammaire.

| Attribut | Cibles | Sémantique |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | classificateur d’effets computationnels. Sortes : `pure` \| `io` \| `state` \| `async` \| `exception` (alias `exn`) \| `nondet` (alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | niveau (∞,∞)-catégorique. Niveau : entier \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | coordonnée de point fixe ε + budget d’approximation en profondeur finie (Théorème 141.T). |
| `@ludic_design` | type, valeur | marque une valeur comme un dessein ludique (arbre de preuve évalué paresseusement). |
| `@cut_elimination[(bound = <int>)]` | fn, theorem | borne d’étapes d’élimination des coupures. Par défaut 1000. |

Exemples :

```verum
// Fonction classifiée comme effectuant des E/S.
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

// Marqueur de type de (∞, 1)-catégorie (niveau Lurie HTT).
@infinity_category(omega)
public type Topos is { ... };

// Calcul récursif autopoïétique avec coupure à profondeur 32.
@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

// Dessein de preuve ludique avec borne d’élimination des coupures par défaut (1000).
@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

// Borne inférieure explicite pour une CI à budget restreint.
@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

**Note architecturale** : ces attributs sont des marqueurs consultatifs, et non des
primitives d’aiguillage du compilateur. Ils vivent dans le méta-système selon le
principe *les attributs typés sont réservés à l’aiguillage interne du compilateur*.
La validation réside dans les méta-fonctions `parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination` (toutes dans `core/meta/diakrisis_attrs.vr`).

### Lecture des attributs consultatifs {#reading-advisory-attributes}

Lisez le nom et l’étendue source via `Attribute.name()` et `Attribute.span()`.
`first_arg()` et `get_arg(index)` empruntent les arguments dans l’ordre du code source. Un argument
manquant, un indice négatif ou un indice au-delà de la fin retourne `Maybe.None`.
`AttributeArg.is_named()` distingue les arguments nommés des arguments positionnels.
`has_name(name)`, `as_ident()`, `as_string()` et `as_int()` vérifient le
nom réel et le genre de valeur de l’argument.

`get_named_arg(name)` emprunte le premier argument correspondant. `named_args()` et
`positional_args()` conservent chacun l’ordre des entrées correspondantes, y compris les
doublons. `as_key_values()` retourne des noms détenus et des valeurs empruntées. Pour conserver
des paires clé-valeur complètes après la sortie de portée de l’attribut, consommez-le avec
`into_key_values()`. Ces deux opérations préservent les noms dupliqués et omettent les
entrées positionnelles.

`as_ident_list()` copie les valeurs d’identifiants des arguments positionnels et nommés, dans l’ordre du source. Les identifiants répétés conservent leurs positions. Les littéraux de chaîne et les nombres sont ignorés. Les noms retournés restent disponibles après que l’attribut est sorti de portée.

Les analyseurs consultatifs conservent l’étendue source fournie. Par exemple, un identifiant
`ExN` passé à `parse_effect_attr` donne le genre canonique
`DiakrisisEffectKind.Exception`. Un littéral de chaîne ayant la même orthographe donne
`Maybe.None`. Lisez la valeur validée avec `kind()`, `level()`, `epsilon()` et
`depth()`, ou `bound()`, selon l’attribut.

## Attributs personnalisés {#custom-attributes}

Définis par l’utilisateur via `@meta_macro` (voir
**[Langage → Métaprogrammation](/fr/docs/language/meta/overview)**).

Les attributs consultatifs Diakrisis Partie B ci-dessus sont eux-mêmes
implémentés à travers cette même infrastructure de méta-macros — les utilisateurs peuvent
ajouter leurs propres classificateurs dans des méta-modules frères sans modifier
le compilateur.

## Voir aussi {#see-also}

- **[Langage → Attributs](/fr/docs/language/attributes)** — guide
  d’utilisation.
- **[Langage → Métaprogrammation](/fr/docs/language/meta/overview)** —
  écrire vos propres attributs.
- **[Référence → Grammaire](/fr/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  classification complète des attributs (internes au compilateur vs méta-système).

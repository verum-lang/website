---
sidebar_position: 14
title: "Extraction de programmes"
description: "Élévation par correspondance de Curry-Howard des preuves constructives vers du code exécutable (Verum / OCaml / Lean / Coq), avec des enveloppes de liaison native via realize=."
locale: "fr"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/fr/docs/verification/program-extraction"
---

# Extraction de programmes {#program-extraction}

`verum extract` parcourt chaque marqueur `@extract` / `@extract_witness` /
`@extract_contract` dans votre projet et émet le **contenu
computationnel** de chaque déclaration marquée sous forme de code
exécutable dans le langage cible. C'est le complément opérationnel de
`verum export` (qui exporte `typed-ir` et `owl2-fs`, tout en refusant
les formats de certificats d'assistants de preuve externes avec le code de
sortie `106` ; voir [Exportation de preuves](./proof-export.md)).

## Démarrage rapide {#quick-start}

Extrayez directement du code exécutable à partir d’une fonction pure
formellement vérifiée dont les obligations de preuve sont effacées à
l’exécution :

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Fondement théorique — la correspondance de Curry-Howard {#1-theoretical-underpinning-the-curry-howard-correspondence}

L'identification fondatrice de la théorie des types entre *preuves* et
*programmes* est ce qui donne tout son sens à l'extraction :

```text
                  Côté logique                   Côté computationnel
      ----------------------------       ------------------------------
      Proposition         A              Type                      A
      Preuve de A         a : A          Terme de type A           a : A
      Implication         A → B          Type de fonction          A → B
      Conjonction         A ∧ B          Type produit              A × B
      Disjonction         A ∨ B          Type somme                A + B
      Quant. universel    ∀ x:A. P(x)    Fonction dépendante  Π x:A. P(x)
      Quant. existentiel  ∃ x:A. P(x)    Paire dépendante     Σ x:A. P(x)
      Négation            ¬A             Fonction vers ⊥           A → Empty
      Égalité (HoTT)      a = b          Type chemin          Path<A>(a,b)
      Raffinement         {x:A | P(x)}   Sigma sur Bool       Σ x:A. P(x)
```

Une preuve de `∀x. ∃y. P(x, y)` est donc une fonction qui, pour tout
`x` donné, produit à la fois un `y` et un témoin attestant que `P(x, y)`
est vérifié. Le *contenu computationnel* est la fonction `λ x → y`
elle-même ; tout le reste constitue la preuve destinée au vérificateur.

`verum extract` indique le type d'extraction dans le commentaire
d'en-tête émis (`@extract` / `@extract_witness` / `@extract_contract`)
et génère un squelette pour la cible de votre choix. (Dans l'émetteur
actuel, les trois marqueurs utilisent le même abaissement de corps
`emit_scaffold` et ne synthétisent pas d'assertions de contrat à
l'exécution pour `@extract_contract`, ni n'extraient de corps de preuve
pour `@extract_witness`.)

### Pourquoi cela compte en pratique {#why-this-matters-in-practice}

- Le code déployé en production a *déjà été prouvé correct* dans le
  vérificateur de Verum. L'extraction n'est pas une étape de preuve
  distincte — c'est la projection du terme vérifié sur une surface
  exécutable.
- Le code extrait ne dépend pas de Verum à l'exécution ; vous pouvez le
  déployer dans tout environnement qui compile OCaml / Lean / Coq ou
  qui exécute directement Verum.
- La surface d'erreur se réduit au *traducteur vers la cible*, au
  *compilateur cible* et à l'*environnement d'exécution* — dont aucun
  n'appartient à la TCB de preuve.

## 2. Les trois modes d'extraction {#2-the-three-extraction-modes}

| Marqueur | Ce qui est émis | Usage typique |
|----------|-----------------|---------------|
| `@extract` | corps de déclaration (noyau pur abaissé ou squelette) | algorithmes concrets avec pré/postconditions vérifiées |
| `@extract_witness` | expression de proposition de la déclaration (étiquetée `@extract_witness` dans l'en-tête) | spécifications d'existence constructives |
| `@extract_contract` | corps de déclaration étiqueté `@extract_contract` dans l'en-tête (la synthèse d'assertions de contrat à l'exécution n'est pas encore émise) | déclarations frontières marquées pour préservation de contrat |

Chaque marqueur accepte :

- Une **cible** positionnelle optionnelle : `verum` (par défaut),
  `ocaml`, `lean` ou `coq`.
- Un mot-clé optionnel **`realize="<fn_name>"`** qui délègue à une
  fonction native écrite à la main au lieu de synthétiser le corps.

Une même déclaration peut porter plusieurs marqueurs `@extract` ; toutes
les cibles écrivent dans un unique répertoire de sortie plat
(`extracted/<decl>.<ext>`).

### 2.1 `@extract` — extraction du corps complet {#2-1-extract-full-body-extraction}

Utilisez-le lorsque la fonction ou le théorème possède un contenu
computationnel significatif que vous souhaitez obtenir sous forme de
code exécutable :

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Après `verum extract`, `extracted/factorial.vr` émet le squelette pour
la cible Verum. Pour les cibles non Verum (`ocaml`, `lean`, `coq`),
`emit_scaffold` génère actuellement des squelettes unitaires sans
argument (`let factorial () = …`, `def factorial : Unit := …`,
`Definition factorial := … .`) sans abaisser les listes de paramètres
ni les types de retour ; les déclarations paramétrées nécessitent donc
de raccorder les paramètres avant de compiler sous `dune`, `lake` ou
`coqc`.

### 2.2 `@extract_witness` — extraction du témoin uniquement {#2-2-extractwitness-witness-only-extraction}

Utilisez-le pour marquer des théorèmes constructifs en vue de
l'extraction de témoin. Dans l'émetteur actuel,
`collect_extract_requests` abaisse l'expression `proposition` du
théorème en un squelette sans argument étiqueté `@extract_witness`
plutôt que de synthétiser un témoin exécutable à partir du corps `proof` :

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — extraction avec préservation de contrat {#2-3-extractcontract-contract-preserving-extraction}

Marque une déclaration dont le raffinement est destiné à être vérifié à
une frontière FFI ou moins typée :

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Dans l'émetteur actuel (`emit_scaffold`), `@extract_contract` consigne
le type de marqueur dans le commentaire d'en-tête du fichier et émet le
même squelette de corps abaissé que `@extract` — l'injection automatique
d'assertions à l'exécution n'est pas encore générée.

## 3. Cibles et conventions par cible {#3-targets-and-per-target-conventions}

| Cible | Extension | Commentaire | Syntaxe de bloc | Forme du module |
|-------|-----------|-------------|-----------------|-----------------|
| `verum` | `.vr` | `//` | `{ … }` | re-vérifier avec `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Les chemins de sortie pointent par défaut vers
`<project>/extracted/<decl-name>.<ext>` ; remplacez-les avec
`--output <dir>`.

### 3.1 Matrice de couverture {#3-1-coverage-matrix}

Les traducteurs OCaml / Lean / Coq sont *à couverture partielle par
conception* — ils traduisent le cœur purement fonctionnel de manière
idiomatique et basculent sur un squelette à commentaire de métadonnées
pour les formes hors de leur vocabulaire. La cible `verum` est
structurelle (signature + corps mot pour mot) et couvre tout ce que
`verum check` accepte.

| Construction | Verum | OCaml | Lean 4 | Coq |
|--------------|:-----:|:-----:|:------:|:---:|
| Littéraux (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variables / chemins | ✓ | ✓ (décorés) | ✓ | ✓ |
| Opérateurs binaires (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Comparaisons (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Opérateurs bit à bit (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / etc. | `&&&` / `\|\|\|` | ✗ (préfixe uniquement) |
| Logique && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Concaténation `++` | ✓ | `@` | `++` | `++` |
| Unaires `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Appels de fonctions | ✓ | ✓ | ✓ | ✓ |
| Appels de méthodes `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Accès aux champs `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Pipeline `\|>` | ✓ | ✓ (natif) | ✓ (natif) | `(f x)` (réécriture) |
| Tuples `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Indexation `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (valeur par défaut requise) |
| NullCoalesce `a ?? b` | ✓ | match sur `Option` | match sur `some` | match sur `Some` |
| Expressions `match` | ✓ | ✓ | ✓ | ✓ |
| Fermetures `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Gardes de branches `match` | ✓ | ✗ | ✗ | ✗ |
| Fermetures avec `async` / `move` / contexte | ✓ | ✗ | ✗ | ✗ |
| Méthodes génériques avec `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutation, `async`, `await` | ✓ | ✗ | ✗ | ✗ |
| Motifs d'enregistrement / tranche / intervalle | ✓ | ✗ | ✗ | ✗ |

Lorsqu'une sous-forme n'est pas prise en charge, le traducteur renvoie
`None` et l'émetteur se replie sur un commentaire de métadonnées
contenant le code source Verum d'origine pour une traduction manuelle :

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Cela maintient le fichier structurellement bien formé (il compile
comme un bouchon) sans émettre silencieusement du code erroné.

### 3.2 Décoration des identifiants {#3-2-identifier-mangling}

OCaml impose des règles d'identifiants plus strictes que Verum :

- Les identifiants Verum sont alphanumériques + tiret bas — déjà
  valides en OCaml.
- Les noms Verum commençant par un chiffre sont préfixés par `_`
  (par ex. `1foo` → `_1foo`).
- Les caractères non alphanumériques dans les noms définis par
  l'utilisateur sont convertis en `_` (par ex. `plus.comm` → `plus_comm`).
- Les noms de liaisons OCaml de premier niveau (`mangle_ocaml_ident`)
  préfixent par `_` les noms commençant par une majuscule ASCII et
  passent la lettre initiale en minuscule (par ex. `Foo` → `_foo`),
  tandis que `ocaml_lower::mangle_ident` au niveau des expressions
  préserve les constructeurs de variante commençant par une majuscule.

Les émetteurs Lean et Coq ne décorent pas les identifiants.

### 3.3 Échappement des chaînes {#3-3-string-escaping}

Les conventions de guillemets et d'échappement de chaque cible sont
respectées :

| Cible  | `"` | `\` | saut de ligne | non-ASCII |
|--------|-----|-----|---------------|-----------|
| OCaml  | `\"` | `\\` | `\n` | transmis tel quel (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | transmis tel quel (UTF-8) |
| Coq    | `""` | transmis tel quel | transmis tel quel | transmis tel quel |

## 4. La directive `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` court-circuite le chemin de synthèse du corps : au lieu
d'abaisser le terme de preuve, l'émetteur génère une fine enveloppe
qui délègue à la fonction native nommée. La signature de surface
vérifiée est préservée ; le corps devient un unique appel de délégation.

C'est le schéma canonique pour lier une spécification vérifiée à un
intrinsèque d'exécution, une enveloppe d'appel système étrangère ou une
primitive SIMD/assembleur écrite à la main — sans perdre les types
vérifiés par preuve à la frontière.

### 4.1 Quand l'utiliser {#4-1-when-to-use-it}

- La preuve capture le *contrat* d'une primitive qui existe déjà dans
  un autre environnement d'exécution (libc, OpenSSL, un intrinsèque
  matériel).
- Le corps Verum est un emplacement réservé ou du pseudocode qui n'est
  pas le chemin d'exécution visé.
- Vous voulez que le vérificateur impose un raffinement au site d'appel,
  mais que le calcul effectif atteigne une implémentation optimisée à la
  main.

### 4.2 Formes d'enveloppe par cible {#4-2-per-target-wrapper-shapes}

| Cible  | Enveloppe |
|--------|-----------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Exemple pas à pas — liaison `realize` native {#4-3-worked-example-x25519-binding}

```verum
// Liaison illustrative `@extract(ocaml, realize = ...)` pour une
// enveloppe de multiplication scalaire X25519 (dans la stdlib,
// `core/security/ecc/x25519.vr` se lie directement via
// `@intrinsic("verum.x25519.scalar_mult")` plutôt que `@extract`).
// Passer `ocaml` explicitement sélectionne une sortie `.ml` ; omettre
// la cible sélectionne `verum` (`.vr`) par défaut.

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Le corps est un emplacement réservé — la liaison realize prend le relais
    // au moment de l'extraction. Le vérificateur vérifie toujours les types de la
    // surface, de sorte que les appelants obtiennent la signature vérifiée par preuve
    // sans payer le coût du portage de référence en Verum.
    ...
}
```

Après `verum extract`, la sortie OCaml est :

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Vous pouvez combiner une cible explicite avec `realize=` :

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Cibles multiples, une seule liaison {#4-4-multiple-targets-one-binding}

Empilez les marqueurs `@extract` pour ventiler une même liaison
`realize` sur plusieurs familles de cibles :

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Flux CLI — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argument | Signification |
|----------|---------------|
| (aucun argument) | parcourt chaque `.vr` sous le répertoire du manifeste |
| `<file.vr>` | analyse uniquement le fichier nommé |
| `--output <dir>` | écrit dans `<dir>/` (par défaut `extracted/`) |

Codes de sortie :

- `0` — exécuté jusqu'au bout (y compris lorsqu'aucun marqueur n'est
  trouvé ou lorsque certains fichiers non analysables sont comptabilisés
  comme `skipped`).
- non nul — erreur d'E/S ou erreur stricte d'argument CLI.

`discover_vr_files` parcourt l'arborescence du projet via
`walkdir::WalkDir` (dans l'ordre du système de fichiers, sans tri) et
écrit un fichier par déclaration extraite dans `<output>/<decl>.<ext>`.

## 6. Piste d'audit et frontière de confiance {#6-audit-trail-and-trusted-boundary}

Chaque fichier émis comporte un en-tête qui indique :

1. Le type d'extraction (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. La cible.
3. Le fichier `.vr` source d'où provient la déclaration.
4. Si une liaison `realize=` est active, ainsi que le nom de la fonction
   native liée.
5. Si l'abaissement du corps a réussi ou s'est replié sur le squelette à
   commentaire de métadonnées.

Ces cinq lignes sont stables, lisibles par machine et conçues pour être
filtrables via `grep` par les auditeurs en aval :

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Les liaisons `realize` font partie de la frontière de confiance — le
vérificateur a prouvé la *surface*, pas l'implémentation native.
Suivez-les explicitement dans votre audit de chaîne logistique.

## 7. Comparaison — `extract` vs `export` {#7-comparison-extract-vs-export}

| Axe | `verum extract` | `verum export` |
|-----|-----------------|----------------|
| Sortie | code exécutable / squelettes | IR typée versionnée (`typed-ir`) ou ontologie en syntaxe fonctionnelle OWL 2 (`owl2-fs`) |
| Cible par défaut | Verum (re-vérifiable) | aucune (doit passer `--to`) |
| Cibles prises en charge | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (les formats d'assistants de preuve externes `dedukti`, `coq`, `lean`, `agda`, `metamath` sont refusés avec le code de sortie `106` avant toute écriture) |
| Pilote par décl. | attributs typés `@extract*` | fichier unique vérifié (`typed-ir`) ou attributs `@owl2_*` du projet (`owl2-fs`) |
| Chemin de sortie par défaut | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) ou `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Prise en charge `realize=` | oui | non |

Utilisez `verum extract` lorsque vous voulez du **code exécutable** dérivé de
déclarations vérifiées. Utilisez `verum export --to typed-ir` ou
`--to owl2-fs` pour des artefacts d'AST typé ou d'ontologie OWL 2 ; pour des
certificats de preuve natifs vérifiés (`verum-native/1` / `.vproof`), consultez
[Exportation de preuves](./proof-export.md) et
[Rejeu natif de preuves](../tooling/native-proof-replay.md).

## 8. Schémas et recettes courants {#8-common-patterns-and-recipes}

### 8.1 Extraction multi-cibles {#8-1-multi-target-extraction}

Émettez la même définition vérifiée vers plusieurs langages cibles en
empilant les marqueurs `@extract` :

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Pipeline CI (après raccordement des signatures de paramètres dans les squelettes unitaires non Verum) :

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Marquer les exportations FFI avec `@extract_contract` {#82-refinement-preserving-ffi-export}

Étiquetez les déclarations frontières avec `@extract_contract` afin que
les revues et l'outillage en aval sachent que le raffinement porte un
contrat (en gardant à l'esprit que l'émetteur `emit_scaffold` actuel
consigne `@extract_contract` dans le commentaire d'en-tête sans encore
synthétiser d'assertions à l'exécution) :

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Spécification vérifiée, implémentation optimisée à la main {#8-3-verified-spec-hand-tuned-implementation}

Épinglez une surface vérifiée à une routine optimisée à la main sans
perdre la signature vérifiée par preuve :

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Le corps Verum prouve la post-condition ; la liaison realize
    // achemine les appels à l'exécution vers la primitive SIMD.
    ...
}
```

### 8.4 Extraction sélective {#8-4-selective-extraction}

Ne parcourez qu'un seul fichier :

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Pratique pour les boucles CI internes serrées où le parcours complet du
projet est superflu.

## 9. Pièges courants {#9-common-pitfalls}

- **Le repli du traducteur n'est pas un échec.** Un squelette à
  commentaire de métadonnées dans une sortie OCaml/Lean/Coq signifie
  que la construction est sortie du sous-ensemble à couverture
  partielle ; le code source Verum vérifié est préservé dans le
  commentaire. Traduisez manuellement ou conservez la cible Verum.
- **`realize=` court-circuite entièrement l'abaissement du corps.** Si
  vous définissez `realize="..."`, le corps est remplacé sans condition
  par l'enveloppe de délégation — le traducteur n'est jamais consulté.
  Utilisez-le lorsque vous *voulez* explicitement cette liaison.
- **La syntaxe cible est idiomatique par cible, pas du Verum littéral.**
  `Eq` s'abaisse vers `=` en OCaml, `==` en Lean (égalité décidable à
  l'exécution), `=?` en Coq (égalité Bool mathcomp). Consultez le
  tableau de couverture à la §3.1 avant de vous reposer sur une surface
  spécifique.
- **Identifiants décorés (OCaml uniquement).** La sortie OCaml de
  premier niveau décore `plus.comm` en `plus_comm` et les noms
  commençant par une majuscule `Foo` en `_foo`. Les émetteurs Lean et
  Coq conservent les noms d'identifiants Verum mot pour mot sans
  décoration.
- **Les gardes de `match` déclenchent un repli.** Une branche `match`
  dotée d'une garde `when` renvoie `None` depuis le traducteur (repli
  gracieux). Restructurez en `if` imbriqué dans le corps pour que le
  traducteur partiel puisse le traiter.

## 10. Voir aussi {#10-see-also}

- **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry#program-extraction)** — tableau complet des attributs.
- **[Référence → Commandes CLI](/fr/docs/reference/cli-commands#verum-extract-file-output-dir)** — référence des options.
- **[Vérification → Exportation de preuves](/fr/docs/verification/proof-export)** — exporter des *certificats de preuve* (plutôt que du contenu de programme).
- **[Vérification → Flux CLI](/fr/docs/verification/cli-workflow)** — surface CLI complète de vérification.
- **[Langage → Attributs](/fr/docs/language/attributes)** — guide d'utilisation des attributs.

---
sidebar_position: 12
title: Règles de lint
description: "Documentation Verum : Règles de lint."
locale: "fr"
canonicalId: "reference/lint-rules"
canonicalSha256: "2c3c10c6d8c3156f"
slug: "/fr/docs/reference/lint-rules"
---

# Catalogue des règles de lint {#lint-rules-catalogue}

Les règles de lint regroupées ici appartiennent à quatre catégories —
**sûreté**, **vérification**, **performance** et **style** — chacune ayant
une incidence distincte lorsque vous choisissez un préréglage :

- Le préréglage `strict` promeut chaque avertissement de **sûreté** et de
  **vérification** en *erreur*. Les garde-fous CI exigeant une tolérance zéro
  utilisent ce mode.
- Le préréglage `relaxed` rétrograde les avertissements en *info* et les infos
  en *hint*. Mode de suggestion adapté à l'IDE qui ne bloque jamais une
  compilation.
- Le préréglage `recommended` (par défaut) conserve chaque règle à sa sévérité
  intégrée. Le juste milieu.

Chaque règle possède un nom stable en kebab-case. C'est ce nom que vous passez
à `[lint.severity]`, aux attributs `@allow / @deny / @warn` et au filtre
`--severity` — le linter ne vous demande jamais d'orthographier la même chose
de deux manières différentes.

Pour inspecter ou afficher les règles directement depuis le binaire, sans
quitter le terminal :

```bash
verum lint --list-rules                # liste alphabétique avec catégories
verum lint --explain unused-import     # documentation complète + exemple d'une règle
```

Pour la configuration, voir **[Référence → Configuration du linter](/fr/docs/reference/lint-configuration)**.
Pour l'utilisation en CLI, voir **[Référence → Commandes CLI → `verum lint`](/fr/docs/reference/cli-commands#verum-lint)**.

:::tip{title="Modèle de documentation d'une règle"}
Chaque entrée de règle ci-dessous suit la même structure :

- Titre `` ### `<rule-name>` — *<level>* [— <category>] ``.
- Résumé en une ligne décrivant la forme de bogue détectée par la règle.
- Un exemple **déclencheur** — le plus petit extrait qui active la règle.
- Un exemple **silencieux** montrant la forme corrigée.
- Paramètres de configuration (lorsque la règle en possède) sous `[lint.<section>]`.
- Renvois vers les règles apparentées.

Lorsque vous rédigez une règle personnalisée, suivez le même modèle — la page
de documentation générée s'intègre ainsi au reste du catalogue.
:::

## Vérification {#verification}

Propre à Verum. Ces règles couvrent les types de raffinement, la vérification
formelle et les lacunes de correction de preuves qu'aucun autre linter ne peut
exprimer, car aucun autre langage ne dispose de cette couche.

### `unchecked-refinement` — *warn* {#unchecked-refinement-warn}

Une fonction comportant des paramètres ou une valeur de retour à type de
raffinement ne porte pas d'annotation `@verify`. Les types de raffinement
décrivent une obligation ; une fonction qui ne la prouve jamais reporte le
travail sur l'exécution.

```verum
// déclenche
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}

// rend le lint silencieux — l'obligation est désormais vérifiée formellement.
@verify(formal)
public fn divide(a: Int, b: Int{ it != 0 }) -> Int {
    a / b
}
```

### `redundant-refinement` — *hint* — pilotée par l'AST {#redundant-refinement-hint-ast-driven}

Un prédicat de raffinement qui s'évalue toujours à `true` n'apporte rien par
rapport au type de base non raffiné — supprimez `{ … }` pour simplifier.

```verum
// déclenche (le prédicat est toujours vrai)
type Always is Int{ true };

// silencieux — la borne est significative
type Pos is Int{ it > 0 };
```

### `empty-refinement-bound` — *error* — pilotée par l'AST {#empty-refinement-bound-error-ast-driven}

Une borne de raffinement sans **aucun habitant** — le type ne peut jamais
avoir de valeur. Presque toujours une erreur de copier-coller. Le diagnostic
affiche l'intervalle vide :

```verum
type Empty is Int{ it > 100 && it < 50 };
//   ^^^^^ refinement predicate has no inhabitants:
//         bound `101..=49` is empty
```

### `unrefined-public-int` — *warn* {#unrefined-public-int-warn}

Une fonction publique reçoit ou retourne un paramètre `Int` / `Text` brut sans
raffinement. Le système de types ne peut pas exprimer les contraintes d'usage,
de sorte que tout appelant peut passer n'importe quoi ; les bogues ne sont
interceptés qu'à l'exécution. Désactivée par défaut ; activez-la avec :

```toml
[lint.refinement_policy]
public_api_must_refine_int  = true
public_api_must_refine_text = false
```

```verum
// déclenche (paramètres Int bruts)
public fn add(a: Int, b: Int) -> Int { a + b }

// silencieux — l'usage est explicite au niveau des types
public fn add(a: Int{ it > 0 }, b: Int{ it > 0 }) -> Int { a + b }
```

### `verify-implied-by-refinement` — *warn* {#verify-implied-by-refinement-warn}

Une fonction utilise des types de raffinement à n'importe quelle position de sa
signature mais ne possède pas `@verify(...)`. L'obligation au niveau des types
n'est alors contrôlée qu'à l'exécution, annulant l'intérêt de la vérification
statique des raffinements. Activez-la avec :

```toml
[lint.refinement_policy]
require_verify_on_refined_fn = true
```

```verum
// déclenche
public fn pos_only(x: Int{ it > 0 }) -> Int { x }

// silencieux — possède @verify (quelle que soit la stratégie)
@verify(formal)
public fn pos_only(x: Int{ it > 0 }) -> Int { x }
```

### `public-must-have-verify` — *hint* {#public-must-have-verify-hint}

Chaque fonction publique devrait déclarer sa stratégie de vérification —
`runtime`, `static`, `formal`, etc. La sévérité par défaut est `hint` car tout
projet ne souhaite pas vérifier formellement chaque fonction publique.
Activez-la avec :

```toml
[lint.verification_policy]
public_must_have_verify = true
```

Pour les bases de code critiques pour la sécurité, cela transforme « vous avez
oublié `@verify` » en erreur de compilation.

## Sûreté {#safety}

### `parse-error` — *error* {#parse-error-error}

Méta-règle. Fait remonter les échecs de l'analyseur syntaxique sous forme de
diagnostic structuré afin que l'utilisateur sache que la moitié AST du pipeline
de lint a été ignorée pour ce fichier. Les règles par balayage textuel
ci-dessus ont tout de même été exécutées ; les passes pilotées par l'AST
(raffinement / capacité / contexte / linéarité / inter-fichiers) n'ont PAS été
exécutées, car elles exigent un `Module` analysé.

Une entrée par erreur d'analyse syntaxique (l'analyseur peut signaler une
courte liste lorsqu'il parvient à récupérer). Le diagnostic reprend l'empan et
le message propres à l'analyseur ; le champ `suggestion`, lorsqu'il est présent,
contient l'indication de récupération de l'analyseur.

```text
// déclenche — accolade non fermée
fn main() { let x = 1;
            ^                   // parser error: expected `}` before EOF

// silencieux — bien formé
fn main() { let x = 1; }
```

Cette règle est toujours active. Elle ne peut pas être désactivée via
`[lint.severity]` ou `@allow` car perdre la couverture AST n'est jamais un
choix de l'utilisateur — cela reflète toujours un fichier cassé. Corrigez
l'erreur de syntaxe pour la faire disparaître.

### `missing-context-decl` — *error* {#missing-context-decl-error}

La fonction utilise un contexte (par ex. `Logger.info(...)`) sans déclaration
`using [Logger]` correspondante dans la portée. L'exécution échouerait avec
une panique de contexte manquant ; cette règle l'intercepte au moment du lint.

```verum
// déclenche — Database non déclaré
fn save(user: &User) {
    Database.execute("INSERT …", List.new());
}

// silencieux
fn save(user: &User) using [Database] {
    Database.execute("INSERT …", List.new());
}
```

### `mutable-capture-in-spawn` — *error* {#mutable-capture-in-spawn-error}

Une variable `mut` est capturée par une fermeture `spawn`. Cela présente un
risque de course aux données — le parent et la tâche lancée peuvent tous deux
écrire au même emplacement mémoire.

```verum
let mut counter: Int = 0;
spawn { counter = counter + 1 };   // déclenche
```

### `missing-error-context` — *warn* {#missing-error-context-warn}

Propagation d'erreur sans contexte — `?` propage l'erreur interne sans
indiquer *ce qui était tenté*. Ajoutez `.context("…")` afin que le message
résultant soit exploitable.

```verum
let bytes = fs.read("config.json")?;            // déclenche
let bytes = fs.read("config.json").context("loading project config")?;
```

### `unused-result` — *warn* {#unused-result-warn}

Le résultat d'une fonction retournant `Result<T, E>` (ou tout type `@must_use`)
est ignoré sans inspection. Les erreurs disparaissent silencieusement.

```verum
// déclenche — l'erreur est ignorée
write_to_disk(&buf);

// silencieux — gestion explicite
let _ = write_to_disk(&buf);          // abandon intentionnel
write_to_disk(&buf)?;                 // propagation
```

### `missing-cleanup` — *warn* {#missing-cleanup-warn}

Un type qui définit des méthodes manuelles de libération de ressource (`close()` ou
`free()`) n'a pas d'implémentation de destructeur automatique. Compter sur les
appelants pour penser à un appel explicite à `close()` provoque des fuites de
ressources lors des retours anticipés ou sur les chemins d'erreur.

Le protocole destructeur de la bibliothèque standard de Verum dans
`core.base.protocols` est `Drop` (`fn drop(&mut self)`), invoqué automatiquement
par le moteur d'exécution lorsqu'une valeur possédée sort de portée :

```verum
// déclenche — close() manuel sans protocole destructeur
type FileHandle is { fd: Int };

implement FileHandle {
    public fn close(&mut self) { close_fd(self.fd); }
}

// nettoyage RAII idiomatique avec core.base.protocols.Drop
type FileHandle is { fd: Int };

implement Drop for FileHandle {
    fn drop(&mut self) { close_fd(self.fd); }
}
```

:::note{title="Vérification actuelle par balayage textuel"}
La passe par balayage textuel de `missing-cleanup` recherche actuellement un
en-tête `implement Cleanup for <Type>` plutôt que `implement Drop for <Type>`.
Si un type de ressource implémente `Drop` et déclenche tout de même
`missing-cleanup`, désactivez l'avertissement sur la déclaration avec
`@allow("missing-cleanup", reason = "implements Drop")`.
:::

### `missing-timeout` — *warn* {#missing-timeout-warn}

Un appel bloquant (`recv`, `await`, `join`) sans délai d'expiration. Un pair
bloqué peut suspendre l'appelant indéfiniment ; spécifiez une échéance.

```verum
let v = rx.recv();                              // déclenche — bloque indéfiniment
let v = timeout(5.secs(), rx.recv_fut()).await; // silencieux
```

Il n'existe pas de `recv_with_timeout`. Un `Receiver` propose les méthodes
synchrones `recv` / `try_recv` et l'attendable `recv_fut()` ; l'échéance
provient du combinateur générique `timeout(duration, future)` dans
`core.async.timer`. (`send_timeout` existe bien et constitue la moitié
asymétrique — son propre commentaire de documentation mentionne un
`recv_timeout` qui n'a jamais été écrit.)

### `unsafe-ref-in-public` — *warn* {#unsafe-ref-in-public-warn}

Une fonction publique expose `&unsafe T` dans son API. Le Niveau 2 (`unsafe`)
est sans surcoût mais exige une preuve manuelle de sûreté à chaque site d'appel ;
le garder hors des surfaces publiques force la preuve à résider dans le code
de l'implémenteur, et non chez chaque consommateur.

```verum
// déclenche
public fn raw_buffer(buf: &unsafe [Byte]) -> Int { /* ... */ }

// silencieux — encapsulez l'intérieur unsafe derrière une surface checked
public fn raw_buffer(buf: &checked [Byte]) -> Int {
    // Le niveau fait partie de la RÉFÉRENCE, pas d'une méthode de conversion : `&unsafe x`,
    // jamais `x.as_unsafe()` — qui n'est déclaré nulle part et ne figure pas
    // non plus dans la grammaire.
    let n = unsafe { raw_len(&unsafe buf) };
    /* ... */
}
```

### `unsafe-without-capability` — *warn* {#unsafe-without-capability-warn}

La fonction déclare des blocs `unsafe { ... }` mais ne porte pas d'attribut
`@cap(...)`. Le système de capacités de Verum rend chaque relâchement de sûreté
explicite au niveau des types ; cette règle transforme cette convention en
vérification statique. (Note : `@cap(...)` n'est actuellement pas enregistré
dans le validateur d'attributs du compilateur et émet `W0400` ; voir le
[registre d'attributs](/fr/docs/reference/attribute-registry).)

```toml
[lint.capability_policy]
require_cap_for_unsafe = true
```

```verum
fn raw_unsafe() -> Int { unsafe { 42 } }            // déclenche

@cap(name = "memory.unsafe", domain = "low_level")
fn declared_unsafe() -> Int { unsafe { 42 } }       // silencieux
```

### `ffi-without-capability` — *warn* {#ffi-without-capability-warn}

Même principe pour les déclarations FFI. Les éléments annotés `@ffi(...)` ou
`@extern(...)` doivent également déclarer `@cap(...)` afin que la capacité à
la frontière étrangère reste traçable.

```toml
[lint.capability_policy]
require_cap_for_ffi = true
```

```verum
@ffi("libc")
fn raw_ffi() -> Int { 0 }                           // déclenche

@cap(name = "ffi.libc", domain = "ffi")
@ffi("libc")
fn declared_ffi() -> Int { 0 }                      // silencieux
```

### `forbidden-context` — *error* {#forbidden-context-error}

La fonction utilise un contexte (`using [X]`) que la configuration
`[lint.context_policy.modules]` du projet interdit dans son chemin de module.
Désactivée par défaut ; activez-la en déclarant des règles :

```toml
[lint.context_policy.modules]
"core.*"        = { forbid     = ["Database", "Logger"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow      = ["Database", "Logger"] }
```

La correspondance la plus spécifique l'emporte (`"core.math.*"` prime sur
`"core.*"`). Le diagnostic nomme le chemin du module, le contexte incriminé,
le glob correspondant et la raison :

```text
error: module `core.math.linalg` may not use context `Database`
       (matched pattern `core.math.*`, forbid_all = true)
       [forbidden-context]
```

## Performance {#performance}

### `large-copy` — *warn* {#large-copy-warn}

Un enregistrement ≥ 256 octets (par défaut) est passé par valeur plutôt que
par référence, copiant de nombreux octets à chaque appel.

```verum
fn render(scene: Scene) { … }         // déclenche (Scene est volumineux)
fn render(scene: &Scene) { … }        // silencieux
```

### `cbgr-hotspot` — *info* {#cbgr-hotspot-info}

Une boucle serrée comportant de nombreux déréférencements de références gérées
par CBGR. Chaque déréférencement entraîne un surcoût cible `< 15 ns` ;
promouvoir en `&checked` (prouvé sûr par le compilateur) le ramène à 0 ns.

```verum
let n = vec.len();
for i in 0..n {
    process(&data[i]);   // déclenche — &data est gérée
}
// après promotion :
let data: &checked List<Item> = make_checked(&data);
```

### `unbounded-channel` — *warn* {#unbounded-channel-warn}

`unbounded_channel()` sans limite de capacité peut croître jusqu'à épuisement de la
mémoire (OOM) sous une charge de production déséquilibrée. Spécifiez une borne
explicitement.

```verum
let (tx, rx) = unbounded_channel();              // déclenche
let (tx, rx) = bounded(1024);       // silencieux
```

### `redundant-clone` — *warn* {#redundant-clone-warn}

`.clone()` sur une valeur qui n'est plus utilisée après ce point — un
déplacement (*move*) aurait été gratuit. Fréquent lorsqu'on supprime des
emprunts lors d'une refactorisation.

```verum
// déclenche — `name` est consommé à sa dernière utilisation, aucun clone requis
fn greet(name: Text) {
    print(f"hello, {name.clone()}");
}

// silencieux — la version avec déplacement est plus courte et plus rapide
fn greet(name: Text) {
    print(f"hello, {name}");
}
```

`--fix` supprime automatiquement le `.clone()` final ; la charge utile
`fix.edits` fournit la plage d'octets précise pour les actions de code LSP.

### `cbgr-budget-exceeded` — *warn* {#cbgr-budget-exceeded-warn}

Applique les budgets de coût de déréférencement CBGR par module déclarés sous
`[lint.cbgr_budgets]`. Une référence CBGR gérée (`&` / `&mut`) à l'intérieur
d'un module dont le budget `max_check_ns` est inférieur au coût effectif par
déréférencement déclenche cette règle ; promouvez les références critiques vers
`&checked` (prouvé par le compilateur, 0 ns) ou `&unsafe` (preuve manuelle de
sûreté, 0 ns).

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"   # fichier JSON de profil optionnel

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }         # 0 = références gérées interdites
```

La résolution choisit le motif de module le plus spécifique et se replie sur
`default_check_ns`. Lorsque `measurements` pointe vers un profil JSON lisible
conforme au schéma ci-dessous, le `deref_ns_p99` enregistré pour le module est
comparé à `max_check_ns` (déclenchant la règle lorsque
`max_check_ns < deref_ns_p99`) :

```json
{
  "schema_version": 1,
  "modules": {
    "app.handlers": { "deref_ns_p99": 25 }
  }
}
```

Lorsque `measurements` est omis, absent ou illisible, l'application utilise
l'estimation statique de 15 ns par déréférencement (en émettant un avertissement
sur stderr si un fichier configuré échoue à l'analyse) : tout module dont le
budget est inférieur à 15 ns signale statiquement chaque référence gérée
`&` / `&mut`.

## Style {#style}

### `unused-import` — *warn* {#unused-import-warn}

Une instruction `mount` dont les importations ne sont jamais utilisées dans le
fichier. Basée sur l'AST lorsque le fichier est analysé avec succès ; bascule
sur un balayage textuel dans le cas contraire.

### `deprecated-syntax` — *error* {#deprecated-syntax-error}

Rust-ismes ou autre syntaxe obsolète qui ne se compile pas en Verum valide ou
qui a été retirée après avoir été valide. Le diagnostic affiche le remplacement
correct :

| Rust-isme | Verum |
|-----------|-------|
| `Box::new(x)` | `Heap.new(x)` |
| `Vec<T>` | `List<T>` |
| `String` | `Text` |
| `struct Name { … }` | `type Name is { … };` |
| `enum Name { A, B }` | `type Name is A \| B;` |
| `impl Trait for T` | `implement Trait for T` |
| séparateur de chemin `::` | `.` |

Pour `Box::new(x)`, appliquez la modification suggérée à la main. D'autres
diagnostics, comme `Vec<T>`, disposent de modifications que `verum lint --fix`
peut appliquer automatiquement.

### `empty-match-arm` — *warn* {#empty-match-arm-warn}

Une branche de `match` au corps vide ou réduit à `()`. Supprimez la branche
(laissez le motif générique `_` la traiter) ou ajoutez un corps.

### `todo-in-code` — *warn* {#todo-in-code-warn}

Un commentaire `TODO` / `FIXME` / `HACK` dans le code de production (c.-à-d.
hors de `tests/` / `benches/`). Configurez la sévérité ou supprimez par chemin
via `[lint.severity]` ou `[lint.per_file_overrides]`.

### `single-variant-match` — *hint* {#single-variant-match-hint}

Un `match` avec une seule branche autre que `_`. Un `if let` est plus court et
plus clair.

```verum
// déclenche
match maybe_value {
    Some(v) => use_value(v),
    _ => {},
}
// forme préférée
if let Some(v) = maybe_value {
    use_value(v);
}
```

### `missing-type-annotation` — *hint* {#missing-type-annotation-hint}

Une expression complexe (appels de méthodes chaînés, appel générique) sans
annotation de type explicite. Les annotations rendent le type inféré visible
aux lecteurs.

### `shadow-binding` — *info* {#shadow-binding-info}

Une liaison `let` masque une liaison d'une portée englobante. Supprimez
localement avec `@allow("shadow-binding")` ou ajustez la sévérité sous
`[lint.severity]`.

```verum
let x = 1;
{
    let x = 2;     // déclenche
}
```

### `naming-convention` — *warn* {#naming-convention-warn}

L'identifiant ne respecte pas la convention `[lint.naming]` du projet. Par
construction : `fn`, `type`, `const`, `variant`, `field`, `module`, `generic`.
Valeurs reconnues :

`snake_case | kebab-case | PascalCase | camelCase | SCREAMING_SNAKE_CASE | lowercase | UPPERCASE`.

```toml
[lint.naming]
fn       = "snake_case"
type     = "PascalCase"
const    = "SCREAMING_SNAKE_CASE"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]    # exceptions FFI / conventionnelles
type = ["I32", "F64"]
```

```verum
fn camelFn() { … }       // déclenche (fn doit être en snake_case)
type bad_type is Int;    // déclenche (type doit être en PascalCase)
```

### `max-line-length` — *hint* {#max-line-length-hint}

La ligne source dépasse `[lint.style].max_line_length` caractères. Compte les
*caractères* UTF-8, et non les octets. Défaut 100 ; réglez à 0 pour
désactiver.

```toml
[lint.style]
max_line_length = 100
```

### `max-fn-lines` — *hint* {#max-fn-lines-hint}

Le corps de la fonction dépasse `[lint.style].max_fn_lines`. La longueur est
calculée à partir de l'empan source de l'élément — du mot-clé `fn` jusqu'à
l'accolade fermante. Défaut 80.

```toml
[lint.style]
max_fn_lines = 80
```

### `max-fn-params` — *hint* {#max-fn-params-hint}

La fonction déclare plus de paramètres que `[lint.style].max_fn_params`.
Défaut 5.

```toml
[lint.style]
max_fn_params = 5
```

### `max-match-arms` — *hint* {#max-match-arms-hint}

Une expression `match` comporte plus de branches que
`[lint.style].max_match_arms`. Parcourt l'AST, de sorte que les `match`
imbriqués sont vérifiés indépendamment. Défaut 12.

```toml
[lint.style]
max_match_arms = 12
```

### `public-must-have-doc` — *hint* {#public-must-have-doc-hint}

Une fonction ou un type public ne possède pas de commentaire de documentation
`///`. La détection inspecte les lignes source situées juste au-dessus de
l'élément, en ignorant les lignes vides et les attributs `@`, jusqu'à
rencontrer `///` (silencieux) ou autre chose (déclenche).

```toml
[lint.documentation]
public_must_have_doc = true
```

```verum
public fn no_doc() -> Int { 0 }    // déclenche

/// Returns zero.
public fn yes_doc() -> Int { 0 }   // silencieux
```

### `architecture-violation` — *error* {#architecture-violation-error}

Un `mount` franchit une frontière de couche (absent de `allow_imports`) ou
correspond à une interdiction explicite. Désactivée par défaut ; activez-la en
déclarant des couches et/ou des interdictions :

```toml
[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.architecture.bans]
"core.crypto" = ["core.testing"]
"app.ui"      = ["app.persistence", "app.network"]
```

Résolution des couches : correspondance par préfixe de segments supérieurs la
plus spécifique. Résolution des interdictions : une clé telle que
`"core.crypto"` couvre `core.crypto` ainsi que tout chemin imbriqué dessous
(`core.crypto.sign`, …) ; les motifs glob fonctionnent aussi (`"core.*"`).

```text
error: module `core.util` (layer `core`) may not import `domain.users`
       — not in `allow_imports`
       [architecture-violation]
error: module `core.crypto.sign` may not import `core.testing`
       — explicit ban (matched `core.crypto`)
       [architecture-violation]
```

### `custom-ast-rule` — *warn* {#custom-ast-rule-warn}

Méta-règle couvrant chaque entrée définie par l'utilisateur dans
`[[lint.custom]]` qui utilise le bloc `[lint.custom.ast_match]` au lieu d'une
expression régulière `pattern`. Chaque règle utilisateur émet des diagnostics
sous son propre `name` et participe au flux standard de sévérité
(`[lint.severity]`, surcharges par fichier, `@allow(...)` dans le source,
filtre `--severity`).

L'outil de correspondance AST expose quatre formes — une couverture exhaustive
des motifs que la plupart des équipes souhaitent exprimer sans écrire de passe
en Rust :

| `kind` | Sélecteurs | Déclenche sur |
|--------|------------|---------------|
| `method_call` | `method = "<name>"` | appels `recv.method(args)` |
| `call` | `path = "<a.b.c>"` | appels libres par chemin pointé (`a.b.c(args)`) |
| `attribute` | `name = "<attr>"` | éléments annotés avec `@attr` |
| `unsafe_block` | (aucun) | chaque bloc `unsafe { … }` |

Exemple concret :

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

```text
error: use `?` or `expect("why")` instead of unwrap() [no-unwrap-in-prod]
  --> src/main.vr:8:13
```

Les règles par motif AST sont strictement plus précises que les règles par
expression régulière — elles parcourent le module analysé via
`verum_ast.Visitor` et ne se déclenchent donc pas sur du texte à l'intérieur
de littéraux de chaîne ou de commentaires. Le schéma complet est documenté dans
[`[[lint.custom]]` · Règles par motif AST](/fr/docs/reference/lint-configuration#ast-pattern-rules).

## Règles inter-fichiers {#cross-file-rules}

Ces règles opèrent sur le corpus assemblé, et non fichier par fichier. Elles
interviennent dans la phase post-agrégation après l'exécution de chaque passe
par fichier, et voient ainsi le graphe complet des `mount`, l'ensemble complet
des symboles publics ainsi que le source de chaque fichier. Utiles pour les
règles nécessitant une vue à l'échelle du projet : détection de cycles,
recherche de code mort, cohérence de l'API publique.

### `circular-import` — *error* {#circular-import-error}

Parcours en profondeur (DFS) sur le graphe des `mount` ; signale chaque cycle
une fois à son nœud d'entrée, avec la chaîne complète dans le message
(`a → b → c → a`). Se déclenche uniquement sur les cycles entièrement compris
dans le corpus — `mount-cycle-via-stdlib` intercepte la variante plus subtile
où le cycle passe par une réexportation de la bibliothèque standard.

```verum
// déclenche — src/a.vr ↔ src/b.vr
// src/a.vr
mount b;          // a dépend de b
public fn from_a() { b.from_b(); }

// src/b.vr
mount a;          // et b dépend de a — cycle
public fn from_b() { a.from_a(); }
```

Correction classique : extrayez les types partagés dans un troisième module
feuille que les deux peuvent importer.

### `orphan-module` — *hint* {#orphan-module-hint}

Un fichier `.vr` sous `src/` qu'aucun autre fichier n'importe. Ignore les
conventions de point d'entrée (`main.vr` / `lib.vr` / `mod.vr`) ainsi que tout
fichier dont le nom pointé possède un préfixe déjà importé — `mount foo`
couvre `foo.bar` implicitement.

### `dead-module` — *hint* {#dead-module-hint}

Un fichier n'est atteint depuis aucun point d'entrée le long du graphe des
`mount`. Diffère de `orphan-module` : `orphan-module` signifie *« personne ne
l'importe »* ; `dead-module` signifie *« aucune chaîne de `mount` depuis un
point d'entrée ne l'atteint »* — un fichier peut être importé tout en restant
inaccessible lorsque la chaîne elle-même est morte.

### `unused-public` — *hint* — opt-in {#unused-public-hint-opt-in}

Symbole public dont le nom n'apparaît comme identifiant autonome dans aucun
autre fichier. Heuristique — les renommages qualifiés et l'utilisation par
réflexion sont hors périmètre ; désactivée par défaut pour éviter les faux
signalements sur les projets de bibliothèques dont les consommateurs vivent
hors de l'espace de travail. Activez-la via :

```toml
[lint.rules.unused-public]
enabled = true
```

### `unused-private` — *hint* {#unused-private-hint}

Symbole non public sans appelant dans son propre fichier. Complète
`unused-public` ; ensemble, ils couvrent le code mort des deux côtés de la
frontière de visibilité. Ignore `main` / `init` / `_start` — les points
d'entrée d'exécution sont référencés de l'extérieur.

```verum
// déclenche — helper est privé et jamais appelé
fn helper() -> Int { 0 }
fn main() {}
```

```verum
// silencieux — main appelle helper
fn helper() -> Int { 0 }
fn main() { let _ = helper(); }
```

Utilisez `@allow("unused-private")` sur la déclaration lorsque le symbole est
volontairement conservé pour un usage futur ; la règle reste silencieuse pour
cet élément précis sans se désactiver sur tout le fichier.

### `inconsistent-public-doc` — *hint* — opt-in {#inconsistent-public-doc-hint-opt-in}

Un module exporte K symboles publics, dont M portent des commentaires de
documentation `///`. Se déclenche lorsque 0 < M < K — le cas d'incohérence.
Le tout-ou-rien est laissé tranquille (certains modules n'ont légitimement pas
besoin de documentation ; c'est le choix de l'utilisateur). Activez-la via :

```toml
[lint.rules.inconsistent-public-doc]
enabled = true
```

### `mount-cycle-via-stdlib` — *warn* {#mount-cycle-via-stdlib-warn}

Un fichier du corpus utilisateur importe un chemin de la bibliothèque standard
(`core.X`, ou l'historique `stdlib.X`) dont le premier segment après le préfixe
recouvre un espace de noms utilisateur de premier niveau. Intercepte le cycle
aller-retour que `circular-import` manque parce que la bibliothèque standard est
une boîte noire du point de vue du linter. Les faux positifs sont rares mais
possibles — supprimez avec `@allow("mount-cycle-via-stdlib")` lorsque le chemin
est une redirection légitime d'un autre nom.

### `pub-exports-unsafe` — *warn* {#pub-exports-unsafe-warn}

La signature d'un symbole public mentionne `&unsafe` ou `unsafe fn`. Intercepte
une fuite involontaire de surface non sûre à la frontière de l'API publique du
projet. L'inspection de la signature s'effectue au niveau textuel sur le
source de la déclaration ; le taux de faux positifs est faible car ces jetons
n'apparaissent pratiquement jamais dans du code sûr.

### `bool-eq-in-conjunction` — *warn* {#bool-eq-in-conjunction-warn}

Une passe de vérification pilotée par l'AST (`BoolEqInConjunctionPass` dans
`lint_engine.rs`) qui signale les tests d'égalité booléenne à l'intérieur de
conjonctions logiques (par exemple `flag == true && ...` ou `a == false && ...`)
là où un prédicat booléen direct ou une négation est plus clair et évite un
encodage SMT redondant.

## Tableau croisé sévérité / catégorie {#severity-category-cross-reference}

| Règle | Cat. | Défaut | Implémentation |
|-------|------|--------|----------------|
| `missing-context-decl` | safety | error | balayage textuel |
| `deprecated-syntax` | style | error | balayage textuel + correction auto |
| `mutable-capture-in-spawn` | safety | error | balayage textuel |
| `empty-refinement-bound` | verification | error | **AST** (lint_engine.rs) |
| `unchecked-refinement` | verification | warn | balayage textuel |
| `bool-eq-in-conjunction` | verification | warn | **AST** (lint_engine.rs) |
| `unused-import` | style | warn | balayage textuel |
| `missing-error-context` | safety | warn | balayage textuel |
| `large-copy` | performance | warn | balayage textuel |
| `unused-result` | safety | warn | balayage textuel |
| `missing-cleanup` | safety | warn | balayage textuel |
| `unbounded-channel` | performance | warn | balayage textuel |
| `missing-timeout` | safety | warn | balayage textuel |
| `redundant-clone` | performance | warn | balayage textuel |
| `empty-match-arm` | style | warn | balayage textuel |
| `todo-in-code` | style | warn | balayage textuel |
| `unsafe-ref-in-public` | safety | warn | balayage textuel |
| `cbgr-hotspot` | performance | info | balayage textuel |
| `single-variant-match` | style | hint | balayage textuel |
| `missing-type-annotation` | style | hint | balayage textuel |
| `redundant-refinement` | verification | hint | **AST** (lint_engine.rs) |
| `unrefined-public-int` | verification | warn | **AST** |
| `verify-implied-by-refinement` | verification | warn | **AST** |
| `public-must-have-verify` | verification | hint | **AST** |
| `unsafe-without-capability` | safety | warn | **AST** |
| `ffi-without-capability` | safety | warn | **AST** |
| `forbidden-context` | safety | error | **AST** |
| `architecture-violation` | style | error | **AST** |
| `cbgr-budget-exceeded` | performance | warn | **AST** |
| `naming-convention` | style | warn | **AST** |
| `max-line-length` | style | hint | **AST** |
| `max-fn-lines` | style | hint | **AST** |
| `max-fn-params` | style | hint | **AST** |
| `max-match-arms` | style | hint | **AST** |
| `public-must-have-doc` | style | hint | **AST** |
| `circular-import` | style | error | **AST** (corpus) |
| `orphan-module` | style | hint | **AST** (corpus) |
| `unused-public` | style | hint | **AST** (corpus, opt-in) |
| `unused-private` | style | hint | **AST** (corpus) |
| `dead-module` | style | hint | **AST** (corpus) |
| `inconsistent-public-doc` | style | hint | **AST** (corpus, opt-in) |
| `mount-cycle-via-stdlib` | style | warn | **AST** (corpus) |
| `pub-exports-unsafe` | safety | warn | balayage textuel |
| `parse-error` | safety | error | méta-règle de l'analyseur syntaxique |
| `custom-ast-rule` | style | warn | **AST** (définie par l'utilisateur) |
| `shadow-binding` | style | info | balayage textuel |

Les règles pilotées par l'AST (bâties sur `verum_ast.Visitor`) ont zéro faux
positif sur leur objet — `redundant-refinement` ne peut pas être trompée par
un `{ true }` dans un littéral de chaîne ou un commentaire, contrairement à
une règle par balayage textuel. Les deux moteurs se complètent : les règles AST
lisent la *structure*, les règles par balayage textuel lisent les *chaînes*,
et chacun est l'outil adapté à une forme de preuve donnée.

## Familles de lints internes au compilateur {#compiler-internal-lint-families}

Les règles autonomes `verum lint` ci-dessus utilisent des identifiants en
**kebab-case** et sont énumérées par `verum lint --list-rules`. Un ensemble
distinct de lints internes au compilateur (définis dans `verum_compiler::lint`)
se déclenche pendant la compilation (`verum build`) pour détecter les dérives
dans les sous-systèmes d'intrinsèques, de méta-programmation étagée et de la
bibliothèque standard. Ils utilisent des identifiants en **snake_case** et des
codes `Wxxxx` / `Exxxx` tirés de trois plages :

* `09xx` — diagnostics d'appels d'intrinsèques (`W0900`–`W0903`, `E0900`–`E0906`).
* `10xx` — diagnostics d'évaluation de méta-programmation étagée (`W1000`–`W1002`, `E1000`–`E1005`).
* `05xx` — risques d'API de la bibliothèque standard (`W0505` / `E0500`).

Sur `verum build`, `-D <name>`, `-W <name>`, `-A <name>` et `-F <name>`
configurent les lints de compilation acceptés par
`verum_compiler::lint::LintConfig` (toutes les règles `intrinsic_*` /
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, `doc_integrity` et
`warnings`). Ces familles internes au compilateur sont distinctes du catalogue
`verum lint` et n'apparaissent pas dans `verum lint --list-rules`.

### `intrinsic_*` — diagnostics d'appels d'intrinsèques {#intrinsic-intrinsic-call-diagnostics}

Se déclenche lorsqu'une fonction annotée `@intrinsic("name")` est référencée
d'une manière qui ne correspond pas à la forme enregistrée dans le registre.

| Règle                        | Défaut  | Code Warn / Error | Déclenche sur                                                                 |
|------------------------------|---------|-------------------|-------------------------------------------------------------------------------|
| `missing_intrinsic`          | warn    | `W0901` / `E0901` | Référence à un `@intrinsic("name")` absent du registre.                       |
| `intrinsic_arg_count`        | error   | `W0900` / `E0902` | Mauvais nombre d'arguments sur un site d'appel d'intrinsèque enregistré.      |
| `intrinsic_arg_type`         | error   | `W0900` / `E0903` | Mauvais type d'argument — le contrôle de types de l'intrinsèque a rejeté la forme d'appel. |
| `intrinsic_protocol_bound`   | error   | `W0900` / `E0904` | Le type d'argument ne satisfait pas la contrainte de protocole de l'intrinsèque (par ex. `Add` pour `+`). |
| `intrinsic_platform`         | error   | `W0900` / `E0905` | L'intrinsèque n'est pas disponible sur la plateforme cible actuelle.          |
| `intrinsic_const_eval`       | error   | `W0900` / `E0906` | Un appel d'intrinsèque évalué par `@const` a divergé ou produit une erreur typée. |
| `intrinsic_deprecated`       | warn    | `W0902` / `E0900` | Référence à un intrinsèque enregistré mais déprécié ; suggère le remplacement. |
| `intrinsic_unstable`         | warn    | `W0903` / `E0900` | Référence à un intrinsèque instable ; la promotion vers allow désactive l'avertissement. |

### Diagnostics de méta-programmation étagée {#staged-meta-diagnostics}

Émis par l'évaluateur de méta-programmation étagée (passes d'évaluation
`meta fn` / `meta(N)` / `@const` / `@derive` / `@cfg`) lorsque la discipline
d'étapes est violée.

| Règle                   | Défaut  | Code Warn / Error | Déclenche sur                                                                                   |
|-------------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `stage_mismatch`        | error   | `W1000` / `E1001` | `quote { ... }` dans une fonction `meta` / `meta(N)` génère du code pour la mauvaise étape (l'étape N doit générer l'étape N−1). |
| `cross_stage_call`      | error   | `W1000` / `E1002` | Une fonction `meta` d'étape supérieure appelle directement une fonction d'étape inférieure au lieu de générer du code qui l'appelle. |
| `stage_overflow`        | error   | `W1000` / `E1003` | La fonction déclare une étape dépassant `max_stage_level` configuré dans `Verum.toml`.          |
| `cyclic_stage`          | error   | `W1000` / `E1004` | Le graphe d'appels d'étapes entre fonctions `meta` contient un cycle (ne terminerait pas à la compilation). |
| `invalid_stage_escape`  | error   | `W1000` / `E1005` | L'échappement d'étape `$(stage N){ expr }` (ou `lift(expr)`) indique une étape invalide ou non liée. |
| `unused_stage`          | warn    | `W1001` / `E1000` | Une fonction `meta(N)` est définie mais jamais invoquée pendant la compilation.                  |
| `stage_downgrade`       | warn    | `W1002` / `E1000` | Une fonction `meta(N)` ne génère du code que pour l'étape N−2 ou inférieure et peut être rétrogradée vers une étape plus basse. |

### Risques d'API de la bibliothèque standard {#stdlib-api-hazards}

| Règle             | Défaut  | Code Warn / Error | Déclenche sur                                                                                   |
|-------------------|---------|-------------------|-------------------------------------------------------------------------------------------------|
| `map_get_hazard`  | warn    | `W0505` / `E0500` | `Map.get(key)` utilisé là où `Map.get_or(key, default)` ou le filtrage par motif sur le retour `Maybe` est l'idiome recommandé. |

## Comment contrôler la sévérité des règles {#how-to-control-rule-severity}

Trois moyens, du plus fin au plus global :

```toml
# 1. Par règle, selon son nom (le plus précis)
[lint.severity]
deprecated-syntax = "off"
todo-in-code = "warn"

# 2. Par préréglage
[lint]
extends = "strict"           # promeut les avertissements de sûreté/vérification en erreurs

# 3. Par catégorie — implicite via le tableau des préréglages ci-dessus.
```

Plus un contrôle au site d'appel dans le code source lui-même — les noms de
règles en kebab-case doivent être mis entre guillemets comme littéraux de
chaîne (sans guillemets, `unused-import` s'analyse comme une soustraction).
En cas de chevauchement, l'empan source le plus spécifique l'emporte, et
`@allow` supprime les diagnostics correspondants avant la consultation de la
sévérité configurée :

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("unused-result")
fn must_use_result() -> Result<Int, Error> { /* ... */ }

@warn("redundant-clone")
type LegacyShim is { /* réactive un contrôle plus strict pour ce type */ };
```

Le nom de règle passé à `@allow` / `@deny` / `@warn` est le même identifiant en
kebab-case que celui affiché par `verum lint --list-rules`.

## Voir aussi {#see-also}

- **[Référence → Configuration du linter](/fr/docs/reference/lint-configuration)** — schéma complet.
- **[Référence → Commandes CLI → `verum lint`](/fr/docs/reference/cli-commands#verum-lint)** — options.
- **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.

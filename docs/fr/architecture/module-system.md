---
sidebar_position: 17
title: "Système de modules"
description: "Comment le chargeur, le registre, les allocateurs d’identifiants, les règles de mots-clés et la résolution de méthodes coopèrent au fil des compilations Verum."
locale: "fr"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/fr/docs/architecture/module-system"
---

# Système de modules {#module-system}

Le sous-système des modules est l’unique source de vérité pour résoudre les chemins
pointés tels que `core.mesh.xds.resources` en (a) un fichier concret sur le disque
et (b) un ensemble stable d’éléments exportés visibles par les importateurs. Trois
invariants interdépendants doivent être respectés pour que cela soit correct :

1. **Une clé canonique unique par module.** Un fichier source donné doit être
   adressable par exactement un chemin pointé après canonisation,
   quelle que soit la forme d’importation qui y mène.
2. **Un `ModuleId` unique par module.** Même si plusieurs sous-systèmes
   demandent indépendamment la résolution du même module, ils doivent tous s’accorder
   sur le même `ModuleId` numérique.
3. **Un `ModuleRegistry` unique par compilation.** Il peut exister plusieurs
   *vues* sur le registre (via des poignées `Shared<RwLock<…>>`),
   mais l’état sous-jacent doit être un enregistrement unique et faisant autorité.

Violer l’un quelconque de ces trois invariants produit la même classe de symptômes :
des avertissements `Conflicting export: 'X' already exported from ModuleId(Y)`
où le même nom et le même fichier source apparaissent deux fois sous
des identifiants différents.

## Démarrage rapide {#quick-start}

Montez explicitement `core.collections.map.Map` et exécutez un compteur de mots autonome résolu via le registre canonique des modules de Verum :

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Les trois sous-systèmes {#the-three-subsystems}

| Sous-système | Crate | Rôle |
|--------------|--------|------|
| `ModuleLoader` | `verum_modules` | Recherche les fichiers `.vr` sur le disque, les analyse, met les AST en cache |
| `ModuleRegistry` | `verum_modules` | Détient les `ModuleInfo` chargés + l’allocation des identifiants |
| `Session` | `verum_compiler` | Détient le registre faisant autorité + les allocateurs d’identifiants |

Chaque compilation est ancrée par une unique `Session`. Chaque chargeur et
chaque consommateur en aval (inférence de types, génération de code VBC (Verum Bytecode), vérification)
lit à travers les poignées de la session.

## Canonisation — garantir l’invariant n° 1 {#canonicalisation-ensuring-invariant-1}

Un même fichier peut apparaître sous deux chemins pointés :

- La forme *absolue* déclarée dans le source :
  `module core.mesh.xds.resources;`
- La forme *relative* dérivée du système de fichiers (la racine du chargeur
  est `core/`, donc la clé dérivée du système de fichiers est `mesh.xds.resources`).

Les deux doivent se résoudre vers la même clé. Définir `cog_name` sur
`ModuleLoader` et `ModuleRegistry` impose cela : tout chemin dont le
premier segment correspond au nom du `cog` est canonisé en supprimant
ce segment. `CompilationPipeline::new_core` et `CompilationPipeline::new` fixent tous deux
`cog_name = "core"` sur le registre à l’échelle de la session et sur chaque chargeur
dérivé de la session, de sorte que chaque chargeur applique la même règle
de canonisation.

## Allocation unifiée des identifiants — garantir les invariants n° 2 et n° 3 {#unified-id-allocation-ensuring-invariants-2-and-3}

L’allocation de `FileId` et de `ModuleId` est détenue de manière centralisée par `Session`
afin que des chargeurs indépendants ne génèrent jamais d’identifiants en collision :

- `Session` détient :
  - `next_file_id: Shared<AtomicU32>` — l’allocateur `FileId`
    faisant autorité.
  - La poignée `ModuleRegistry` faisant autorité, qui détient
    `ModuleRegistry::next_id: Shared<AtomicU32>` pour l’allocation des `ModuleId`.
- `ModuleLoader` maintient des compteurs distincts `next_file_id` et
  `next_module_id`, et accepte des allocateurs partagés via
  `set_file_id_allocator` et `set_module_id_allocator`.
- `Session::create_module_loader` connecte les deux allocateurs partagés dans
  chaque chargeur qu’elle crée.
- `Session::module_id_allocator()` et `Session::file_id_allocator()`
  fournissent les poignées `Shared<AtomicU32>` aux chargeurs secondaires
  créés ailleurs (tels que `lazy_resolver` dans `CompilationPipeline::new`).

La règle pratique : **chaque `ModuleLoader` créé au cours d’une
compilation doit être construit via
`session.create_module_loader()` ou attacher explicitement les deux allocateurs
via les accesseurs en écriture**. Appeler `ModuleLoader::new(path)` de manière
isolée crée des compteurs privés et viole l’invariant n° 2.

## Un seul registre, pas un clone — invariant n° 3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` a pour type
`Shared<parking_lot::RwLock<ModuleRegistry>>` — le même type de poignée
que celui détenu par `Session`. `TypeChecker::set_module_registry` clone la
poignée partagée (une incrémentation du compteur de références) plutôt que de cloner le
contenu du registre, de sorte que les modules chargés paresseusement et enregistrés via la
session sont immédiatement visibles lors de la vérification de types sans dérive
d’instantané.

## Déduplication des exports — l’autre moitié {#export-deduplication-the-other-half}

Lorsque les invariants n° 1 à n° 3 sont respectés, `ExportTable::add_export` peut
dédupliquer correctement. Sa règle :

- Même nom + même genre + même `source_module` → aucune opération (déduplication
  de réexportation).
- Même nom + un `Module`, un non-`Module` → le non-module l’emporte
  (par ex. `public module panic;` + `public mount .panic.panic;`).
- Même nom + `Type` contre `Function` + **même** `source_module` →
  une *collision d’espace de noms variante-contre-type* à l’intérieur d’un même module.
  Émet un diagnostic ciblé :

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Sinon → **véritable** conflit. Un `source_module` différent avec
  le même nom et le même genre signifie que deux modules réellement distincts
  exportent tous deux le même nom ; la portée de l’importateur ne peut pas lever l’ambiguïté. Émet :

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Ce que cette règle ne couvre pas"}

Lisez littéralement la dernière proposition : *les deux côtés se résolvent vers le même nom dans
la **portée importatrice***. Le conflit est levé lorsqu’un importateur serait
ambigu — pas lorsque deux modules se contentent de déclarer le même nom.

Vérifié sur une stdlib à trois modules où deux modules
déclarent chacun `public type S` et où un troisième utilise le nom nu sans monter
aucun des deux : la cuisson (*bake*) n’émet **aucun** diagnostic de conflit d’export et
se termine. Rien au niveau de la couche de déclaration ne s’y oppose.

Ce qui se produit à la place se passe une couche plus bas, dans la table des types, et c’est
silencieux. Cette table indexe l’identité sur la paire *(nom simple, genre)* — sa
propre vérification de cohérence stipule que deux entrées de même nom et de même
genre doivent partager un même identifiant — donc deux types enregistrements homonymes ne constituent pas un conflit
à cet endroit, mais un même type enregistré deux fois. La déclaration qui survit a été
décidée par des règles différentes selon les moitiés du type : l’identifiant par
le dernier enregistrement, la disposition des champs par le premier enregistrement. Un module
pouvait recevoir son propre constructeur émettant le nombre de champs d’un autre module.

Pour inspecter les noms de types répétés à travers les modules de la bibliothèque standard :

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Le motif ignore les modificateurs de type optionnels (`affine`, `linear`, `unique`,
`shared`) devant le nom du type, exige `is` afin d’exclure les déclarations de types
associés de protocole (`type Item;`), et capture un identifiant de type commençant par une majuscule.

Une collision dont les deux déclarations ne partagent aucun nom de champ échoue bruyamment sur
le site d’émission, là où le compilateur refuse de deviner un décalage de champ inconnu.
Une collision qui partage un nom de champ constitue le sous-ensemble silencieux,
car le nom *est* bien présent dans la disposition survivante, mais au mauvais index.

:::

## Confidentialité lors du repli par parcours d’AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` applique `Visibility::Public` lors du
parcours d’un AST de module en repli de la table d’exports. Les déclarations privées restent
invisibles aux importateurs, conformément à la table explicite des exports, ce qui empêche
les références transitives vers des types privés de fuiter dans la portée d’un
importateur.

## Récapitulatif des invariants {#invariant-summary}

| Mode de défaillance évité | Cause profonde | Mécanisme de mise en application |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` entre identifiants distincts | Allocateurs d’identifiants parallèles | Compteurs unifiés dans `Session` |
| Même fichier enregistré deux fois | Préfixe de `cog` non canonisé | Suppression de `cog_name` |
| `type not found: Y` lors de la résolution d’un `type X { Y }` importé | Fuite de visibilité de type privé | Parcours d’AST limité aux éléments publics |
| Ensemble de modules obsolète dans le vérificateur de types après chargement paresseux | Instantanés clonés du registre | Poignée partagée `RwLock<ModuleRegistry>` |

## Unicité des noms de types publics — contrat de la table des variantes {#public-type-name-uniqueness-variant-table-contract}

La table des constructeurs de variantes qui sous-tend chaque filtrage par motif sur type somme
est indexée par **nom simple**, et non par chemin qualifié. Deux
déclarations `public type Foo is …` co-actives dans une même configuration de compilation
enregistrent toutes deux leurs variantes sous la même clé `Foo` ;
le second enregistrement masque silencieusement les variantes du premier,
se manifestant plus tard sous forme de paniques à l’exécution *"method `Foo.X` not found"* loin
du site de redéclaration.

Un mécanisme à cliquet à l’échelle de la stdlib garantit l’unicité dans tout `core/`.
La vérification tient compte de `@cfg` — les types placés derrière des attributs
`@cfg(...)` mutuellement exclusifs (`target_os`, `target_arch`, `runtime`) n’entrent
**pas** en collision et peuvent partager un nom simple. Lorsque des implémentations
parallèles selon les variantes `cfg` sont véritablement nécessaires, placez chacune
derrière son propre `@cfg(...)` et réutilisez le même nom simple.

Discipline de nommage utilisée dans `core/` lorsque deux implémentations nécessitent
des types distincts sous le même nom conceptuel :

  * **Préfixe de domaine** pour l’implémentation la plus locale /
    moins canonique ; l’implémentation à portée plus large conserve le
    nom nu. Exemple : le type transverse `core.database.common.error.DbError`
    conserve `DbError` ; celui natif SQLite dans
    `core.database.sqlite.native.l7_api.database` devient
    `SqliteApiDbError`.

  * **Préfixe fournisseur** pour les protocoles réseau : `Pg…` (Postgres),
    `My…` (MySQL). Exemple : `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Préfixe de couche** pour les types natifs SQLite :
    `Sqlite…` pour la surface API de haut niveau (par ex. `SqliteValue` —
    le type de cellule), `SqliteApi…` pour les surfaces d’API C
    (par ex. `SqliteApiValue`, `SqliteApiDbError`),
    `SqliteStat…` pour `sqlite3_stmt_status` / les types de compteurs
    (par ex. `SqliteStatStmtKind`).

  * **Suffixe fonctionnel** pour les types marqueurs : `…Mode` pour
    les marqueurs de mode de transaction
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Le nom canonique** reste attaché au type à portée la plus large :
    `Frame` → `core.term.render.frame` (trame de rendu TUI, centrale
    dans la couche 3 du terminal) ; `core.database.postgres.wire.frame`
    devient `PgFrame`.

## Mots-clés réservés et noms de paramètres {#reserved-keywords-and-parameter-names}

Dans `grammar/verum.ebnf`, seuls **3 mots-clés fondamentaux** sont réservés de manière inconditionnelle
dans toute la grammaire : `let`, `fn` et `is`.

Dans les **positions de liaison et de paramètre** (`let <name> = ...`, `fn f(<name>: T)`
et les liaisons de motifs), le parseur (`verum_fast_parser::pattern`) refuse
**54 jetons mots-clés au total** : les **3 mots-clés fondamentaux réservés** (`let`, `fn`,
`is`) plus **51 mots-clés supplémentaires** :

- **45 jetons supplémentaires refusés par `is_reserved_keyword_token` avec `E071`** :
  mots-clés de flot de contrôle (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), mots-clés de déclaration et modificateurs (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`), et mots réservés par le
  lexeur (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  Utiliser l’un quelconque d’entre eux en position de liaison émet un diagnostic ciblé :

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 jetons ayant une signification fixe non liante en position de motif** :
  `mut`, `ref`, `true`, `false`, `self` et `Self`.

Les autres mots-clés contextuels (tels que `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant` et les mots-clés du DSL de preuve) sont
acceptés comme identifiants de liaison et de paramètre là où il n’y a pas d’ambiguïté. Voir
**[Référence → Mots-clés](/fr/docs/reference/keywords)** pour la classification complète
des mots-clés.

## Littéraux de chaînes d’octets dans les motifs {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` est pris en charge directement :
le lexeur produit `TokenKind::ByteString` et le parseur de motifs le traite
dans `parse_literal_pattern` et dans l’aiguillage littéral-ou-intervalle.

## Déréférencement automatique des pointeurs intelligents sur cible d’affectation {#smart-pointer-auto-deref-on-assignment-target}

L’affectation de champ à travers des récepteurs de type pointeur intelligent (`g.val = 100` où
`g: MutexGuard<Inner>`) suit les mêmes règles de déréférencement automatique que les lectures de champ.

La branche champ de `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
parcourt la chaîne de types associés `Deref.Target` via
`protocol_checker.try_find_associated_type(ty, "Target")`
jusqu’à ce qu’un type possédant le champ demandé apparaisse (ou qu’aucun autre `Target` ne soit
défini), dans une limite de 8 sauts. Les déclarations des protocoles `Deref`/`DerefMut` de la stdlib
constituent l’unique source de vérité — aucune liste codée en dur de pointeurs
intelligents. Les chaînes se composent naturellement : `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Portée des paramètres de type au niveau des méthodes de protocole {#protocol-method-level-type-param-scoping}

Une déclaration de protocole telle que

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

met en jeu deux couches de génériques lors de l’enregistrement d’une implémentation :

- les paramètres au niveau de l’implémentation (par ex. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- les paramètres au niveau de la méthode (`B`, `F` sur `map`)

Si les deux couches partagent la même orthographe (`F` en est un exemple fréquent),
trois garde-fous doivent coopérer pour les garder structurellement distinctes :

1. **Au moment de l’enregistrement du protocole**, chaque générique de niveau méthode est
   lié à une `TypeVar` fraîche dans une portée dédiée. Sans cela,
   `fn map<B, F>` s’abaisserait avec `Type::Named("B")` / `Type::Named("F")`
   au lieu de `Type::Var(fresh)` — ce qui ne pourrait alors plus être désambiguïsé
   de références homonymes autonomes dans la portée de l’implémentation.

2. **`ProtocolMethod.type_param_names`** enregistre la liste des
   noms de génériques de niveau méthode. Cela n’est pas utilisé au niveau de représentation
   de la définition du protocole elle-même, mais est lu lors de toute
   substitution ultérieure sur la signature de la méthode.

3. **`lookup_all_protocol_methods`** élague les noms de niveau méthode
   de la table `subst_map` de niveau implémentation avant d’appeler
   `substitute_type_params`. Cela empêche une liaison de niveau implémentation indexée par `Named`
   de capturer une référence de niveau méthode indexée par `Named`
   ayant la même orthographe.

`generalize_ordered` a été renforcé de manière similaire : une nouvelle variante
`generalize_with_vars` prend directement la liste ordonnée des
`TypeVar`, sans recherche par nom, pour les cas (comme
`register_impl_block`) où l’appelant possède déjà les `TypeVar`
de niveau implémentation et de niveau méthode et souhaite garantir
l’alignement positionnel.

### Réordonnancement pour alignement positionnel {#positional-alignment-reordering}

Lorsqu’une implémentation déclare plus de paramètres de type que n’en
mentionne `for_type`, les paramètres excédentaires doivent être placés APRÈS les emplacements
d’alignement positionnel. Exemple :

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Ordre de déclaration : `[I, B, F]`.
- `for_type = MappedIter<I, F>` — seulement 2 emplacements.
- `receiver.args.len()` sur tout site d’appel = 2.

Si `scheme.vars` est stocké dans l’ordre de déclaration, `bind_limit = 2`
lie `receiver.args[0]` à `I` et `receiver.args[1]` à `B` —
exactement ce qu’il ne faut pas : l’emplacement de `F` est sauté et `B` est empoisonné par
le type de fermeture. `Maybe<B>` remonte alors sous la forme
`Maybe<fn(Int) -> Int>` aux appels `.next()`, et le code utilisateur
échoue avec un message trompeur « expected Int, found fn(Int) -> Int ».

Correction : lors de la formation du schéma, partitionner les `TypeVar` de niveau implémentation
selon qu’elles apparaissent ou non dans `for_type.free_vars()` :

1. **Premier bloc** — `TypeVar` d’implémentation PRÉSENTES dans `for_type`, dans l’ordre
   de déclaration. `receiver.args` se lient positionnellement ici.
2. **Deuxième bloc** — `TypeVar` d’implémentation ABSENTES de `for_type`. Laissées libres ;
   inférées à partir des contraintes / par unification lors de l’appel effectif.
3. **Troisième bloc** — `TypeVar` de niveau méthode (le `<U>` propre à la méthode).

`impl_var_count` stocke la taille du premier bloc — ainsi
`bind_limit = impl_var_count` s’aligne avec `receiver.args.len()`.
Appliqué dans les deux branches Inherent et Protocol de
`register_impl_block_inner`.

Couverture de non-régression :
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — le cas reproducteur
`once_with(|| 5).map(|x| x*10).next()`.

## Récepteurs de type pointeur intelligent appelant des méthodes de protocole {#smart-pointer-receivers-calling-protocol-methods}

### Cascade de déréférencement automatique à l’entrée de la résolution de méthode {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` parcourt la chaîne `Deref.Target`
du récepteur (limitée à 8 sauts) avant d’exécuter la recherche
de méthode. La cascade s’arrête dès que le niveau courant possède la
méthode — ainsi `mutex.lock()` se lie toujours à `Mutex`, et non au
`T` interne. Lorsqu’un déballage produit un `Type::DynProtocol`
(intrinsèquement non dimensionné), le récepteur est enveloppé dans `&dyn ...`
car un protocole dynamique doit vivre derrière une référence pour servir de
récepteur de méthode valide.

L’auxiliaire `type_or_dyn_has_method` répond structurellement à la question « ce
type possède-t-il la méthode ici ? » sans traiter de cas particulier pour aucun
type de pointeur intelligent — il interroge la table des méthodes inhérentes, l’ensemble
des implémentations de protocoles et (pour un protocole dynamique) les déclarations
de protocoles. Aucune liste codée en dur Heap/Shared/MutexGuard : les
déclarations de type associé `Deref.Target` de la stdlib pilotent entièrement
la cascade.

### Recherche de méthode sur `dyn-protocol` {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` gère désormais
`Type::DynProtocol { bounds }` comme récepteur de première classe : lorsqu’aucune
implémentation concrète n’est enregistrée (ce qui est toujours le cas pour un
`dyn` nu), les signatures de méthodes sont servies directement depuis le
`ProtocolDecl.methods` de chaque protocole contraint. Cela reflète la façon dont
`(&dyn Protocol).method(...)` a toujours aiguillé les appels ; le type
`dyn-protocol` est désormais un citoyen de première classe dans le chemin de
recherche.

### Repli diagnostique {#diagnostic-fallback}

L’aiguillage direct `Heap<dyn P>.method()` est entièrement câblé via
la cascade + la résolution post-cascade (ci-dessous). L’indice résiduel
`MethodNotFound` subsiste comme filet de sécurité : lorsqu’une condition en amont
empêche la cascade de se propager sur un site d’appel
spécifique, l’utilisateur reçoit une indication vers le contournement par déréférencement
explicite plutôt qu’un « no method named … » silencieux :

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Dans des conditions normales, ce diagnostic ne se déclenche plus pour
`Heap<dyn P>` / `Shared<dyn P>` ; sa présence dans la sortie
indique un bogue dans la cascade et doit être signalée.

### Résolution `dyn-protocol` post-cascade {#post-cascade-dyn-protocol-resolution}

La cascade aboutit à `&dyn P` pour `Heap<dyn P>` /
`Shared<dyn P>`, mais la branche DynProtocol **précoce** (qui
correspond aux récepteurs `DynProtocol` nus) s’exécute avant la cascade,
si bien que les formes enveloppées la manqueraient autrement. Une résolution
**post-cascade** reflète la branche précoce :

1. Retirer une couche de référence (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) à `recv_ty`.
2. Si le type extrait est `Type::DynProtocol { bounds, .. }`,
   itérer sur `bounds` et servir la méthode depuis
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Vérifier les types des arguments et renvoyer le type de la méthode du protocole.

Combiné avec la cascade, cela ferme la chaîne complète :

```
Heap<dyn Tracer>       (récepteur)
  ↓ Deref.Target       (protocole de la stdlib)
dyn Tracer             (non dimensionné — la cascade enveloppe)
  ↓ envelopper dans &
&dyn Tracer            (sortie de cascade)
  ↓ peler la référence
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer.start_span      ✔ résolu
```

`type_or_dyn_has_method` retire également une couche de référence afin que
la condition d’arrêt de la cascade concorde avec le résolveur
post-cascade : si `&dyn P` possède déjà la méthode, la cascade
s’arrête au lieu de parcourir inutilement d’autres cibles.

Couverture de non-régression :
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` couvre
les trois formes — `Heap<dyn P>`, `Shared<dyn P>` et
`&dyn P` direct.

---
title: Système de modules
description: Comment le chargeur, le registre et les allocateurs d'identifiants coopèrent
locale: "fr"
canonicalId: "architecture/module-system"
canonicalSha256: "882a7b2788debb5b"
slug: "/fr/docs/architecture/module-system"
---

# Système de modules {#module-system}

Le sous-système des modules est l'unique source de vérité pour résoudre les
chemins pointés tels que `core.mesh.xds.resources` en (a) un fichier concret sur
disque et (b) un ensemble stable d'éléments exportés visibles par les
importateurs. Trois invariants imbriqués doivent être satisfaits pour que cela
soit correct :

1. **Une seule clé canonique par module.** Un fichier source donné doit être
   adressable par exactement un chemin pointé après canonicalisation, quelle que
   soit la forme d'importation qui y a mené.
2. **Un seul `ModuleId` par module.** Même si plusieurs sous-systèmes demandent
   indépendamment la résolution du même module, ils doivent tous s'accorder sur
   le même `ModuleId` numérique.
3. **Un seul `ModuleRegistry` par compilation.** Il peut exister plusieurs
   *vues* sur le registre (via des poignées `Shared<RwLock<…>>`), mais l'état
   sous-jacent doit être un enregistrement unique faisant autorité.

La violation de l'un quelconque de ces trois invariants produit la même classe de
symptômes : des avertissements `Conflicting export: 'X' already exported from ModuleId(Y)`
où le même nom et le même fichier source apparaissent deux fois sous des
identifiants différents.

## Les trois sous-systèmes {#the-three-subsystems}

| Sous-système | Crate | Rôle |
|-----------|-------|------|
| `ModuleLoader` | `verum_modules` | Trouve les fichiers `.vr` sur disque, les analyse, met les AST en cache |
| `ModuleRegistry` | `verum_modules` | Possède les `ModuleInfo` chargés + allocation d'identifiants |
| `Session` | `verum_compiler` | Possède le registre faisant autorité + allocateurs d'identifiants |

Chaque compilation est ancrée par une unique `Session`. Chaque chargeur et
chaque consommateur en aval (inférence de types, génération de code VBC,
vérification) lit à travers les poignées de la session.

## Canonicalisation — garantir l'invariant n° 1 {#canonicalisation-ensuring-invariant-1}

Le même fichier peut apparaître sous deux chemins pointés :

- La forme *absolue* déclarée dans la source :
  `module core.mesh.xds.resources;`
- La forme *relative* dérivée du système de fichiers (la racine du chargeur est
  `core/`, donc la clé dérivée du système de fichiers est `mesh.xds.resources`).

Les deux doivent se résoudre vers la même clé. C'est le rôle de `cog_name` sur
`ModuleLoader` et `ModuleRegistry` : lorsqu'il est défini, tout chemin dont le
premier segment correspond au nom du cog est canonicalisé en retirant ce segment.
`Pipeline::new_core` et `Pipeline::new` fixent tous deux `cog_name = "core"` sur
le registre à l'échelle de la session et sur chaque chargeur dérivé de la
session.

Lorsqu'il est défini, le chargeur et le registre à l'échelle de la session
canonicalisent tous deux les chemins dont le premier segment correspond au nom du
cog en retirant ce segment. `Pipeline::new_core` et `Pipeline::new` fixent
chacun `core` comme nom de cog de la session, de sorte que chaque chargeur dérivé
de la session voie la même règle de canonicalisation.

## Allocation unifiée d'identifiants — garantir les invariants n° 2 et n° 3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Avant l'unification, trois compteurs monotones distribuaient indépendamment des
valeurs `ModuleId` :

- `Session::next_file_id` (un compteur de `FileId` qui était *aussi* utilisé
  pour des `ModuleId` dans certains chemins)
- `ModuleRegistry::next_id`
- `ModuleLoader::next_file_id` (le même champ utilisé à la fois comme allocateur
  de `FileId` *et* de `ModuleId` — un bogue distinct)

Comme les trois compteurs évoluaient indépendamment, un `ModuleId` alloué par
l'un pouvait facilement entrer en collision avec un `ModuleId` déjà utilisé par
un autre. Le correctif :

- `Session` possède :
  - `next_file_id: Shared<AtomicU32>` — l'allocateur `FileId` faisant autorité.
  - Indirectement, l'allocateur `ModuleRegistry::next_id: Shared<AtomicU32>`
    (car `Session` possède la poignée du registre).
- `ModuleLoader` dispose de `set_file_id_allocator` et
  `set_module_id_allocator` — tous deux optionnels ; lorsqu'ils sont attachés,
  le chargeur utilise le compteur partagé au lieu de son compteur local.
- `Session::create_module_loader` raccorde les deux allocateurs dans chaque
  chargeur qu'elle crée.
- `Session::module_id_allocator()` et `Session::file_id_allocator()` fournissent
  les poignées `Shared<AtomicU32>` aux chargeurs secondaires créés ailleurs
  (par exemple `lazy_resolver` dans `Pipeline::new`).
- `ModuleLoader::next_file_id` est scindé en deux champs :
  `next_file_id` (`FileId`) et `next_module_id` (`ModuleId`). Cette confusion
  était un bogue.

La règle pratique : **chaque `ModuleLoader` créé durant une compilation doit
être construit via `session.create_module_loader()` OU se voir attacher
manuellement les deux allocateurs via les mutateurs**. Les chargeurs qui
contournent cela avec `ModuleLoader::new(path)` seul obtiennent leurs propres
compteurs privés et brisent l'invariant n° 2.

## Un seul registre, pas un clone — invariant n° 3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::set_module_registry` faisait auparavant `.read().clone()` sur le
contenu du registre de la session vers un second `Shared<ModuleRegistry>`. Les
deux copies dérivaient : les modules chargés paresseusement atterrissaient dans
le registre de la session, mais l'instantané local du vérificateur de types
conservait son état obsolète.

Le champ `TypeChecker::module_registry` est désormais
`Shared<parking_lot::RwLock<ModuleRegistry>>` — le **même** type et la **même**
poignée que possède `Session`. `set_module_registry` ne fait que cloner la
poignée (une incrémentation du compteur de références), et non le contenu.
`self.module_registry` et `self.session_registry` pointent désormais tous deux
vers l'unique registre faisant autorité.

## Déduplication des exports — l'autre moitié {#export-deduplication-the-other-half}

Les invariants n° 1 à n° 3 étant satisfaits, `ExportTable::add_export` peut
dédupliquer correctement. Sa règle :

- Même nom + même sorte + même `source_module` → aucune opération
  (déduplication de réexport).
- Même nom + un `Module`, un non-`Module` → le non-module l'emporte
  (par exemple `public module panic;` + `public mount .panic.panic;`).
- Même nom + `Type` vs `Function` + **même** `source_module` →
  une *collision d'espace de noms variante-vs-type* à l'intérieur d'un même
  module. Émet un diagnostic ciblé :

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Sinon → **vrai** conflit. Un `source_module` différent avec le même nom et
  la même sorte signifie que deux modules véritablement distincts exportent tous
  deux le même nom ; la portée de l'importateur ne peut pas lever l'ambiguïté.
  Émet :

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Ce que cette règle ne couvre pas"}

Lisez littéralement la dernière proposition : *both sides resolve to the same name
in the **importing scope***. Le conflit est levé lorsqu'un importateur serait
ambigu — non lorsque deux modules déclarent simplement le même nom.

Vérifié sur une stdlib à trois modules où deux modules déclarent chacun
`public type S` et un troisième utilise le nom nu sans monter aucun des deux :
la précompilation émet **zéro** diagnostic de conflit d'export et se termine
normalement. Rien au niveau de la couche de déclaration ne s'y oppose.

Ce qui se passe à la place se produit une couche plus bas, dans la table des
types, et c'est silencieux. Cette table indexe l'identité sur la paire
*(nom simple, sorte)* — sa propre vérification de cohérence stipule que deux
entrées portant le même nom et la même sorte doivent partager un même
identifiant — si bien que deux enregistrements homonymes n'y constituent pas un
conflit mais un seul type enregistré deux fois. La déclaration qui survit a été
décidée selon des règles différentes pour les deux moitiés du type : l'identifiant
par la dernière revendication, la disposition des champs par le premier
enregistrement. Un module pouvait recevoir son propre constructeur émettant le
nombre de champs d'un autre module.

Pour inspecter les noms de types répétés à travers les modules de la
bibliothèque standard :

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Trois éléments dans ce motif sont déterminants, et chacun produisait un faux
chiffre avant d'être corrigé. `type affine SqliteTxScope` place un MODIFICATEUR
entre le mot-clé et le nom, si bien qu'un motif qui prend le mot suivant compte
`affine` 41 fois. Exiger `is` exclut `type Item;` — un type associé dans un
protocole, et non une définition — qui sinon arrive en tête de liste avec 326
occurrences. Et restreindre à une initiale majuscule écarte entièrement les
modificateurs en minuscules.

C'est donc le cas courant plutôt qu'un cas limite. Une collision dont les deux
déclarations ne partagent aucun nom de champ échoue bruyamment au site
d'émission — `FIELD-GUESS-HARD-1` refuse de deviner un décalage. Une collision
qui partage un nom de champ constitue le sous-ensemble silencieux, car le nom
*est* présent dans la disposition survivante, au mauvais indice.

:::

## Confidentialité lors du repli par parcours AST {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` parcourait auparavant l'AST du module par
simple correspondance de nom, en ignorant la visibilité. Des types privés
fuyaient donc vers les importateurs dont la table d'exports ne contenait pas
l'élément, et l'importateur tentait alors de résoudre les dépendances de types
transitives du type privé dans sa propre (mauvaise) portée — produisant des
erreurs trompeuses « type not found: X ».

La vérification respecte désormais `Visibility::Public` : les déclarations
privées sont invisibles aux importateurs, en accord avec la table explicite des
exports.

## Modes de défaillance que nous ne voyons plus {#failure-modes-we-no-longer-see}

| Symptôme observé | Cause profonde | Corrigé par |
|------------------|------------|----------|
| `Conflicting export: 'X' from ModuleId(N)` (plusieurs N distincts) | Allocateurs d'identifiants parallèles | Compteur unifié |
| Même fichier enregistré deux fois | Échec de canonicalisation de chemin | Retrait de `cog_name` |
| `type not found: Y` lors de la résolution d'un `type X { Y }` importé | Fuite de type privé | Parcours AST restreint au public |
| Le vérificateur de types voit un ensemble de modules obsolète après chargement paresseux | Dérive de clone du registre | Déduplication par poignée partagée |

## Unicité des noms de types publics — contrat de la table de variantes {#public-type-name-uniqueness-variant-table-contract}

La table des constructeurs de variantes qui sous-tend chaque filtrage par motif
de type somme est indexée par **nom simple**, et non par chemin qualifié. Deux
déclarations `public type Foo is …` co-actives dans la même configuration de
compilation enregistrent toutes deux leurs variantes sous la même clé `Foo` ; le
second enregistrement masque silencieusement les variantes du premier, ce qui se
manifeste plus tard par des paniques à l'exécution *« method `Foo.X` not found »*
loin du site de redéclaration.

Un garde-fou à l'échelle de la stdlib impose l'unicité dans tout `core/`. La
vérification tient compte de `@cfg` — les types placés sous des attributs
`@cfg(...)` mutuellement exclusifs (`target_os`, `target_arch`, `runtime`)
**n'entrent pas** en collision et peuvent partager un nom simple. Lorsque des
implémentations parallèles entre variantes cfg sont véritablement nécessaires,
placez chacune sous son propre `@cfg(...)` et réutilisez le même nom simple.

Discipline de nommage utilisée dans `core/` lorsque deux implémentations ont
besoin de types distincts sous le même nom conceptuel :

  * **Préfixe de domaine** pour l'implémentation la plus locale / la moins
    canonique ; l'implémentation de portée plus large conserve le nom nu.
    Exemple : le type transverse `core.database.common.error.DbError` conserve
    `DbError` ; celui propre à SQLite dans
    `core.database.sqlite.native.l7_api.database` devient `SqliteApiDbError`.

  * **Préfixe de fournisseur** pour les protocoles filaires : `Pg…` (Postgres),
    `My…` (MySQL). Exemple : `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Préfixe de couche** pour les types natifs SQLite :
    `Sqlite…` pour la surface d'API haut niveau (par ex. `SqliteValue` — le
    type cellule), `SqliteApi…` pour les surfaces d'API C (par ex.
    `SqliteApiValue`, `SqliteApiDbError`), `SqliteStat…` pour
    `sqlite3_stmt_status` / sortes de compteurs (par ex. `SqliteStatStmtKind`).

  * **Suffixe fonctionnel** pour les types marqueurs : `…Mode` pour les
    marqueurs de mode de transaction (`SessionMode`, `TransactionMode`,
    `StatementMode`).

  * **Le nom canonique** reste attaché au type de portée plus large :
    `Frame` → `core.term.render.frame` (Frame de rendu TUI, central à la couche
    3 du terminal) ; `core.database.postgres.wire.frame` devient `PgFrame`.

## Mots-clés réservés et noms de paramètres {#reserved-keywords-and-parameter-names}

Avant : utiliser un mot-clé comme nom de paramètre (`fn f(mount: Text)`,
`fn f(fn: Int)`) produisait une erreur d'analyse générique `expected pattern`.

Désormais, l'analyseur lexical du parseur dispose d'une vérification centrale
`is_reserved_keyword_token` ; tout mot-clé apparaissant là où un identifiant
est requis émet :

> 'mount' cannot be used as an identifier here — rename to
> `mount_` or similar

Verum ne réserve catégoriquement que TROIS mots : `let`, `fn`, `is`
(`grammar/verum.ebnf`, « Reserved »). Tout le reste — `type`, `match`, `mount`,
`where`, les mots de contrôle de flux et le reste de la liste de 109 mots — est
CONTEXTUEL : un mot-clé là où la grammaire l'attend, un identifiant ordinaire
ailleurs. La vérification de position d'identifiant du parseur ne rejette un
mot-clé contextuel que dans les positions où l'accepter serait ambigu, ce que
rapporte le diagnostic ci-dessus.

## Littéraux chaînes d'octets dans les motifs {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` — brisait auparavant l'analyseur
de motifs avec `expected pattern`. L'analyseur lexical produisait déjà
`TokenKind::ByteString` ; le parseur l'accepte désormais dans
`parse_literal_pattern` et dans le répartiteur littéral-ou-intervalle.

## Déréférencement automatique des pointeurs intelligents sur la cible d'affectation {#smart-pointer-auto-deref-on-assignment-target}

`g.val = 100` où `g: MutexGuard<Inner>` échouait auparavant avec
« field 'val' not found in type 'MutexGuard' ». L'accès aux champs en mode
lecture (`let x: Int = g.val`) déréférençait déjà les récepteurs de type
pointeur intelligent ; le mode affectation ne le faisait pas.

La branche Field de `check_expr_assignment_target` parcourt désormais la chaîne
`Deref::Target` via
`protocol_checker.try_find_associated_type(ty, "Target")` jusqu'à ce qu'un type
possédant le champ demandé apparaisse (ou qu'aucun autre `Target` ne soit
défini). Limité à 8 sauts. Les déclarations des protocoles `Deref`/`DerefMut`
de la stdlib constituent l'unique source de vérité — aucune liste codée en dur
de pointeurs intelligents. Les chaînes se composent naturellement :
`Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Portée des paramètres de type au niveau des méthodes de protocole {#protocol-method-level-type-param-scoping}

Une déclaration de protocole telle que

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
}
```

met en jeu deux couches de généricité lors de l'enregistrement d'une
implémentation :

- les paramètres au niveau de l'implémentation (par ex. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- les paramètres au niveau de la méthode (`B`, `F` sur `map`)

Si les deux couches partagent une graphie (`F` est un exemple fréquent), trois
gardes doivent coopérer pour les garder structurellement distincts :

1. **Lors de l'enregistrement du protocole**, chaque paramètre générique au
   niveau de la méthode est lié à une `TypeVar` fraîche dans une portée dédiée.
   Sans cela, `fn map<B, F>` s'abaisse avec `Type::Named("B")` /
   `Type::Named("F")` au lieu de `Type::Var(fresh)` — qui ne peuvent alors plus
   être distingués des références libres homonymes dans la portée de
   l'implémentation.

2. **`ProtocolMethod.type_param_names`** enregistre la liste des noms
   génériques au niveau de la méthode. Elle n'est pas utilisée au niveau filaire
   de la définition du protocole elle-même, mais elle est lue lors de toute
   substitution ultérieure sur la signature de la méthode.

3. **`lookup_all_protocol_methods`** élague les noms au niveau de la méthode de
   la table `subst_map` au niveau de l'implémentation avant d'appeler
   `substitute_type_params`. Cela empêche une liaison au niveau de
   l'implémentation indexée par `Named` de capturer une référence au niveau de la
   méthode indexée par `Named` portant la même graphie.

`generalize_ordered` a été durci de manière similaire : une nouvelle variante
`generalize_with_vars` prend directement la liste ordonnée des `TypeVar`, sans
recherche par nom, pour les cas (comme `register_impl_block`) où l'appelant
possède déjà les `TypeVar` de niveau implémentation et de niveau méthode et
souhaite des garanties d'alignement positionnel.

### Réordonnancement par alignement positionnel {#positional-alignment-reordering}

Lorsqu'une implémentation déclare plus de paramètres de type que `for_type` n'en
mentionne, les paramètres supplémentaires doivent être placés APRÈS les
emplacements d'alignement positionnel. Exemple :

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Ordre de déclaration : `[I, B, F]`.
- `for_type = MappedIter<I, F>` — seulement 2 emplacements.
- `receiver.args.len()` à n'importe quel site d'appel = 2.

Si `scheme.vars` est stocké dans l'ordre de déclaration, `bind_limit = 2` lie
`receiver.args[0]` à `I` et `receiver.args[1]` à `B` — exactement l'erreur à
éviter : l'emplacement de `F` est sauté et `B` est empoisonné avec le type de la
fermeture. `Maybe<B>` apparaît alors comme `Maybe<fn(Int) -> Int>` aux appels
`.next()`, et le code utilisateur échoue avec un message trompeur
« expected Int, found fn(Int) -> Int ».

Correctif : lors de la formation du schéma, partitionner les `TypeVar` de
niveau implémentation selon leur présence dans `for_type.free_vars()` :

1. **Premier bloc** — les `TypeVar` d'implémentation PRÉSENTES dans `for_type`,
   dans l'ordre de déclaration. `receiver.args` s'y lient positionnellement.
2. **Deuxième bloc** — les `TypeVar` d'implémentation ABSENTES de `for_type`.
   Laissées libres ; inférées à partir des bornes / de l'unification lors de
   l'appel effectif.
3. **Troisième bloc** — les `TypeVar` de niveau méthode (le propre `<U>` de la
   méthode).

`impl_var_count` stocke la taille du premier bloc — ainsi
`bind_limit = impl_var_count` s'aligne avec `receiver.args.len()`. Appliqué à la
fois dans les branches Inherent et Protocol de `register_impl_block_inner`.

Couverture de non-régression :
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — le cas reproductible
`once_with(|| 5).map(|x| x*10).next()`.

## Récepteurs de type pointeur intelligent appelant des méthodes de protocole {#smart-pointer-receivers-calling-protocol-methods}

### Cascade d'auto-déréférencement à l'entrée de la résolution de méthode {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` parcourt désormais la chaîne `Deref::Target` du
récepteur (limitée à 8 sauts) avant d'exécuter la recherche de méthode. La
cascade s'arrête dès que le niveau courant possède la méthode — ainsi
`mutex.lock()` se lie toujours à `Mutex`, et non au `T` interne. Lorsqu'un
déballage produit un `Type::DynProtocol` (intrinsèquement non dimensionné), le
récepteur est encapsulé dans `&dyn ...` car un dyn-protocole doit résider
derrière une référence pour servir de récepteur de méthode valide.

L'assistant `type_or_dyn_has_method` répond structurellement à la question « ce
type possède-t-il la méthode ici ? » sans traiter de cas particulier pour aucun
type de pointeur intelligent — il interroge la table des méthodes inhérentes,
l'ensemble des implémentations de protocoles et (pour un dyn-protocole) les
déclarations de protocoles. Aucune liste codée en dur `Heap`/`Shared`/`MutexGuard` :
les déclarations de type associé `Deref::Target` de la stdlib pilotent
entièrement la cascade.

### Recherche de méthode sur dyn-protocole {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` gère désormais
`Type::DynProtocol { bounds }` comme un récepteur de première classe :
lorsqu'aucune implémentation concrète n'est enregistrée (ce qui est toujours le
cas pour un `dyn` nu), les signatures de méthodes sont servies directement depuis
le `ProtocolDecl.methods` de chaque protocole contraint. Cela reflète la façon
dont `(&dyn Protocol).method(...)` a toujours été réparti ; le type
dyn-protocole est désormais un citoyen de première classe dans le chemin de
recherche.

### Repli de diagnostic {#diagnostic-fallback}

La répartition directe `Heap<dyn P>.method()` est entièrement raccordée via la
cascade + la résolution post-cascade (ci-dessous). L'indice résiduel
`MethodNotFound` subsiste comme filet de sécurité : lorsqu'une condition en
amont empêche la cascade de se propager sur un site d'appel précis,
l'utilisateur obtient un pointeur vers le contournement par déréférencement
explicite plutôt qu'un silencieux « no method named … » :

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Dans des conditions normales, ce diagnostic ne se déclenche plus pour
`Heap<dyn P>` / `Shared<dyn P>` ; sa présence dans la sortie indique un bogue
dans la cascade et doit être signalée.

### Résolution post-cascade sur dyn-protocole {#post-cascade-dyn-protocol-resolution}

La cascade aboutit sur `&dyn P` pour `Heap<dyn P>` / `Shared<dyn P>`, mais la
branche DynProtocol **précoce** (qui reconnaît les récepteurs `DynProtocol` nus)
s'exécute avant la cascade, si bien que les formes encapsulées la manqueraient
autrement. Une résolution **post-cascade** reflète la branche précoce :

1. Retirer une couche de référence (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) de `recv_ty`.
2. Si le type ainsi dénudé est `Type::DynProtocol { bounds, .. }`, itérer sur
   `bounds` et servir la méthode depuis
   `protocol_checker.get_method_type(protocol_name, method)`.
3. Vérifier le typage des arguments et renvoyer le type de méthode du protocole.

Combiné à la cascade, cela referme la chaîne complète :

```
Heap<dyn Tracer>       (récepteur)
  ↓ Deref::Target      (protocole de la stdlib)
dyn Tracer             (non dimensionné — la cascade encapsule)
  ↓ encapsuler dans &
&dyn Tracer            (sortie de cascade)
  ↓ retirer la référence
dyn Tracer             (post-cascade)
  ↓ protocol_checker
Tracer::start_span     ✔ résolu
```

`type_or_dyn_has_method` retire de même une couche de référence afin que la
condition d'arrêt de la cascade s'accorde avec le résolveur post-cascade : si
`&dyn P` possède déjà la méthode, la cascade s'arrête plutôt que de parcourir
inutilement d'autres cibles.

Couverture de non-régression :
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` couvre les trois formes —
`Heap<dyn P>`, `Shared<dyn P>` et `&dyn P` direct.

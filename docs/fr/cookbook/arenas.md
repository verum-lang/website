---
title: "Arènes pour arbres syntaxiques"
description: "Allouer en masse, libérer en masse. Contourner le CBGR par objet pour les traitements liés à une requête."
locale: "fr"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/fr/docs/cookbook/arenas"
---

# Arènes {#arenas}

Une arène alloue en O(1) par avancement d'un pointeur linéaire (bump pointer), ne libère
jamais d'éléments individuels et invalide tous les objets d'un coup sur un seul appel à `reset()`.

`GenerationalArena` n'implémente **pas** `Drop` : la mémoire est libérée par un appel
explicite à `destroy()`, tandis que `reset()` libère tous les blocs de croissance retirés,
conserve le tampon actif pour réutilisation et incrémente la génération. Ni l'un ni l'autre
ne se produit automatiquement lorsqu'une liaison sort de portée.

**Quand recourir à une arène :**

- Arbres syntaxiques au sein d'une même analyse.
- Objets d'une boucle de jeu au sein d'une même image.
- Allocations scopées à une requête au sein d'une même requête HTTP.
- Tout ce qui possède une « durée de vie par lot » bien définie.

---

## Démarrage rapide {#quick-start}

Allouez des octets depuis une `GenerationalArena` extensible, confirmez la
possession du pointeur et le nombre d'allocations, invalidez tout le lot en
O(1) via `reset()`, puis libérez les tampons sous-jacents avec `destroy()` :

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="C'est une arène d'octets, pas une slotmap"}
`GenerationalArena` n'est **pas générique**, et il n'existe ni `ArenaHandle<T>`,
ni `insert`, `get`, `get_mut` ou `remove`. C'est un allocateur linéaire sur des blocs
d'octets : `alloc` renvoie une **adresse** brute (`Int`), et un unique compteur de génération
partagé invalide toutes les références en cours d'un seul coup lors de `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arène de taille fixe (sans croissance) :
let mut fixed = GenerationalArena.new(4096);       // capacité en OCTETS

// Arène extensible avec croissance par blocs épinglés non bornée (max_capacity = 0) :
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 en cas d'échec
let aligned = arena.alloc_aligned(64, 32);         // pas d'agrandissement automatique sur ce chemin

arena.used()        // octets alloués sur l'ensemble des blocs actifs et retirés
arena.capacity()    // capacité en octets sur l'ensemble des blocs vivants
arena.remaining()   // octets restants dans le bloc actif avant croissance
arena.alloc_count() // allocations individuelles depuis le dernier reset
arena.generation()  // l'estampille pour une ThinRef dans cette arène
arena.contains_ptr(addr)                           // vérifie le bloc actif + les blocs retirés
```

Lorsque le bloc actif d'une arène extensible est plein, `alloc` emploie une **croissance par
blocs épinglés** (*chunked pinning growth*) : elle alloue un nouveau bloc mis à zéro et épingle
le bloc précédent sur place plutôt que de déplacer ou libérer la mémoire antérieure. Les
pointeurs bruts existants et les descripteurs internes de région conservent donc leurs adresses
exactes à travers la croissance jusqu'à leur rembobinage via `restore()`, leur invalidation via
`reset()` ou leur libération via `destroy()`. Fixer `max_capacity = 0` dans `ArenaConfig.custom`
autorise une croissance illimitée ; toute valeur positive de `max_capacity` plafonne la capacité
totale combinée sur tous les blocs vivants.

`alloc_aligned` ne déclenche **pas** de croissance automatique : elle renvoie `0` si
l'allocation alignée dépasse la capacité du bloc actif, car les blocs fraîchement alloués ne
garantissent qu'un alignement de base `ARENA_ALIGNMENT` (8 octets) et non un alignement
arbitraire demandé par l'appelant. Dimensionnez à l'avance une arène qui requiert un alignement
supérieur :

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

La génération est ce qui rend un pointeur périmé *détectable* plutôt que
silencieusement pendant. `arena.generation()` est la valeur à estamper dans une `ThinRef`
construite sur la mémoire de l'arène, afin qu'après un `reset()`, la vérification CBGR sur
cette référence échoue avec `UseAfterFreeError` au lieu de lire des octets
recyclés.

```verum
arena.reset();      // libère les blocs retirés, remet `used` du bloc actif à 0,
                    // conserve le tampon actif pour réutilisation et incrémente la génération
arena.destroy();    // libère tous les blocs (retirés + actif)
```

---

## Allocation scopée par contexte {#context-scoped-allocation}

`GenerationalArena` n'implémente **pas** `Allocator`, il ne peut donc pas être
lié à `AllocationContext`. L'allocateur linéaire qui implémente `Allocator` est
`MemStackAllocator` — les quatre implémenteurs de `Allocator` sont `GlobalAllocator`,
`TieredAllocator`, `SimpleAllocator` et `MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 Mio
    // `provide` est une INSTRUCTION, pas une expression : le bloc n'a pas de valeur,
    // donc le résultat sort par une liaison déclarée à l'extérieur.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // rembobinage en O(1) pour la prochaine analyse
    Result.Ok(ast.unwrap())
}
```

À l'intérieur du bloc `provide`, les fonctions déclarant `using [AllocationContext]` acheminent
leurs allocations via `bump`. À l'extérieur du bloc, le fournisseur englobant reprend la main.
`bump.bytes_used()` et `bump.peak()` indiquent quelle fraction de la réservation le lot a
réellement consommée.

---

## Portées imbriquées — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

La portée de l'arène est explicite plutôt que lexicale, et l'imbrication repose sur la
sauvegarde et la restauration d'un instantané :

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // libère les blocs postérieurs à `mark` et rembobine le pointeur actif
```

`restore` rembobine à travers les frontières de blocs si l'arène a grandi après `mark` :
elle libère le bloc actif courant ainsi que tous les blocs retirés plus récents, réactive le
bloc de l'instantané et restaure son pointeur linéaire et son `alloc_count`. `restore` renvoie
`Bool`, et retourne **`false`** lorsque l'instantané est périmé (arène différente, `reset()` ou
`destroy()` intervenu entre-temps, ou instantané issu d'une branche de rembobinage abandonnée).
Vérifiez cette valeur de retour plutôt que de l'ignorer : un résultat `false` signifie que le
retour en arrière n'a pas eu lieu.

:::warning{title="restore est plus faible que reset"}
`restore` rembobine **sans** incrémenter la génération. Les références brutes pointant dans la
plage annulée deviennent donc invalides par leur adresse (et les blocs libérés sont démappés)
tout en restant **valides** par leur génération pour les vérifications CBGR. `reset()` est
l'opération qui incrémente la génération et rend les références périmées détectables. N'utilisez
`restore` que lorsqu'aucune référence ne s'échappe au-delà du repère d'instantané.
:::

---

## Patron — analyseur syntaxique avec arène {#pattern-parser-with-arena}

Parce que l'arène manipule des octets et des adresses, un arbre typé au-dessus d'elle se
construit comme tout arbre fondé sur des indices : les nœuds résident dans une `List`, et
l'arène soutient la durée de vie du lot plutôt que les nœuds individuels. L'identité de
nœud qu'un analyseur se passe de fonction en fonction est un indice, pas un handle d'arène.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Envelopper cette analyse dans `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
donne aux allocations sensibles au contexte un profil en forme d'arène : une seule réservation
au départ au lieu d'une mise en place CBGR par allocation, et un rembobinage en O(1) à la fin.
`NodeId` reste `Copy`, de sorte que l'arbre ne nécessite aucune annotation de durée de vie.

---

## Performances {#performance}

Une arène surpasse l'allocation sur le tas par objet lorsque les objets sont petits et
partagent une durée de vie par lot bien délimitée : elle échange N allocations individuelles
et N en-têtes CBGR contre une allocation linéaire à travers des blocs contigus épinglés et un
seul incrément de génération lors de `reset()`. Évaluez votre charge de travail sur votre
niveau cible (`verum bench`) pour mesurer le gain par rapport au stockage `Heap<T>` et `List<T>`.

---

## Pièges courants {#pitfalls}

- **Ne conservez pas d'adresse après un `reset()` ou un `destroy()`.** Une
  référence estampillée avec l'ancienne génération échoue à la vérification CBGR au
  déréférencement suivant — c'est le fonctionnement normal de l'arène, pas un bogue à contourner.
- **`alloc` renvoie `0` en cas d'échec** plutôt qu'un `Result`. Vérifiez toujours la valeur `0`.
  Les configurations extensibles grandissent par blocs épinglés sans déplacer les allocations
  antérieures ; `alloc_aligned` ne s'agrandit jamais et renvoie `0` si le bloc actif ne peut pas
  contenir la requête alignée.
- **`restore` renvoie `false`** lorsqu'un instantané est périmé (par exemple après un `reset()`
  ou une branche de rembobinage abandonnée) et libère les blocs alloués après l'instantané sans
  incrémenter la génération. Ne jetez pas ce `Bool`.
- **Appelez `destroy()` explicitement.** `GenerationalArena` n'a pas d'implémentation de `Drop`.
- **Les arènes ne sont pas sûres vis-à-vis des fils par défaut.** Utilisez une arène par thread
  ou protégez l'accès partagé avec `Shared<Mutex<GenerationalArena>>`.
- **N'utilisez pas une arène pour des données qui survivent au lot.** Les résultats
  qui s'échappent doivent être copiés vers du stockage `Heap`/`Shared` ordinaire
  avant la réinitialisation ou la fin de l'arène.

---

## Voir aussi {#see-also}

- **[mem → arène](/fr/docs/stdlib/mem#generationalarena)**
- **[mem → le protocole d'allocateur](/fr/docs/stdlib/mem#allocator-protocol)** —
  ce qu'exige réellement `provide AllocationContext`.
- **[mem → capacités](/fr/docs/stdlib/mem#capabilities)** — les
  bits de capacité estampillés aux côtés de la génération.
- **[Performances](/fr/docs/guides/performance)** — quand utiliser des arènes.

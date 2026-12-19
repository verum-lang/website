---
title: "Arènes pour arbres syntaxiques"
description: "Allouer en masse, libérer en masse. Contourner le CBGR par objet pour les traitements liés à une requête."
locale: "fr"
canonicalId: "cookbook/arenas"
canonicalSha256: "e34d83948c19ae0f"
slug: "/fr/docs/cookbook/arenas"
---

# Arènes {#arenas}

Une arène est un bloc de mémoire qui alloue en O(1), ne libère jamais
d'éléments individuels et invalide tous les objets d'un coup en un seul appel.

`GenerationalArena` n'implémente **pas** `Drop` : le tampon est libéré
par un appel explicite à `destroy()`, et `reset()` conserve le tampon tout en
incrémentant la génération. Ni l'un ni l'autre ne se produit à la sortie de portée.

**Quand recourir à une arène :**

- Arbres syntaxiques au sein d'une même analyse.
- Objets d'une boucle de jeu au sein d'une même image.
- Allocations scopées à une requête au sein d'une même requête HTTP.
- Tout ce qui possède une « durée de vie par lot » bien définie.

---

## `GenerationalArena` {#generationalarena}

:::caution{title="C'est une arène d'octets, pas une slotmap"}
`GenerationalArena` n'est **pas générique**, et il n'existe ni `ArenaHandle<T>`,
ni `insert`, `get`, `get_mut` ou `remove` — une version antérieure de cette page
les décrivait tous. Ce qui est fourni est un allocateur linéaire (bump allocator) sur un
tampon d'octets : il renvoie une **adresse** (`Int`), et un unique compteur de génération
partagé invalide toutes les références en cours d'un seul coup.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

let mut arena = GenerationalArena.new(4096);       // capacité en OCTETS

let addr = arena.alloc(64);                        // 0 si la place manque
let aligned = arena.alloc_aligned(64, 32);         // pas d'agrandissement automatique ici

arena.used()        // octets distribués         arena.capacity()
arena.remaining()   // capacity - used           arena.alloc_count()
arena.generation()  // l'estampille pour une ThinRef dans cette arène
arena.contains_ptr(addr)                           // cette adresse nous appartient-elle ?
```

`alloc` agrandit le tampon lorsque la configuration l'autorise ; `alloc_aligned` ne le
fait pas, car un agrandissement déplace l'adresse de base et la nouvelle base n'a pas à
satisfaire l'alignement demandé par l'appelant. Dimensionnez à l'avance une arène qui
requiert de l'alignement :

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

La génération est ce qui rend un pointeur périmé *détectable* plutôt que
pendant. `arena.generation()` est la valeur à estamper dans une `ThinRef`
construite sur la mémoire de l'arène, afin qu'après un `reset()`, la vérification CBGR sur
cette référence échoue avec `UseAfterFreeError` au lieu de lire des octets
recyclés.

```verum
arena.reset();      // O(1) : incrémente la génération, remet `used` à 0
                    // le tampon lui-même est conservé et réutilisé
arena.destroy();    // restitue le tampon à l'allocateur
```

---

## Allocation scopée par contexte {#context-scoped-allocation}

`GenerationalArena` n'implémente **pas** `Allocator`, il ne peut donc pas être
fourni via `provide`. L'allocateur linéaire qui l'implémente est `MemStackAllocator` — les
quatre implémenteurs de `Allocator` sont `GlobalAllocator`, `TieredAllocator`,
`SimpleAllocator` et `MemStackAllocator`.

```verum
mount core.mem.MemStackAllocator;

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 Mio
    // `provide` est une INSTRUCTION, pas une expression : le bloc n'a pas de valeur,
    // donc le résultat sort par une liaison déclarée à l'extérieur.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide Allocator = bump in {
        ast = Maybe.Some(parse_body(source));   // chaque Heap.new dedans alloue en linéaire
    }
    bump.reset();                      // rembobinage en O(1) pour la prochaine analyse
    Result.Ok(ast.unwrap())
}
```

À l'intérieur du bloc `provide`, chaque allocation `Heap.new(...)` passe
par l'allocateur linéaire. À l'extérieur du bloc, l'allocation CBGR normale
reprend. `bump.used()` et `bump.peak()` indiquent quelle fraction de la
réservation le lot a réellement consommée.

---

## Portées imbriquées — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

:::caution{title="`new_region` n'existe pas"}
Il n'existe ni `core.security.new_region` ni `Region<'_, T>`. La forme
scopée par fermeture que décrivait cette section n'a jamais été implémentée.
:::

La portée de l'arène est explicite plutôt que lexicale, et l'imbrication passe
par une position linéaire sauvegardée :

```verum
type ArenaSnapshot is { used: Int, alloc_count: Int, generation: Int };

let mut arena = GenerationalArena.new(64 * 1024);
let mark = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

arena.restore(mark);      // tout ce qui a été alloué depuis `mark` disparaît
```

`restore` renvoie `Bool`, et renvoie **false** lorsque l'instantané est
périmé — c'est-à-dire lorsqu'un `reset()` est intervenu entre-temps et a incrémenté la génération.
Vérifiez cette valeur au lieu de l'ignorer : un `false` signifie que le retour en arrière n'a
pas eu lieu et que le pointeur d'allocation reste là où `reset` l'a laissé.

:::warning{title="`restore` est plus faible que `reset`"}
`restore` ramène le pointeur d'allocation en arrière **sans** incrémenter la
génération. Les références pointant dans la plage annulée deviennent donc
invalides par leur adresse mais restent **valides** par leur génération : la vérification CBGR réussit et
lit des octets que l'arène a depuis attribués à quelqu'un d'autre. `reset()` est
ce qui rend les références périmées détectables. N'utilisez `restore` que là où vous
pouvez voir que rien n'a conservé de référence par-dessus le repère.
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

Envelopper cette analyse dans `provide Allocator = bump` est ce qui donne au
profil d'allocation la forme d'une arène : une seule réservation au départ au lieu d'une
allocation CBGR à chaque croissance de `List`, et un rembobinage en O(1) à la fin.
`NodeId` reste `Copy`, de sorte que l'arbre ne porte aucune durée de vie dans un cas comme dans l'autre.

---

## Performances {#performance}

Cette page comportait auparavant un tableau — `Heap<Node>` par nœud à 145 ms /
88 Mo contre `GenerationalArena` à 82 ms / 42 Mo sur un M3 Max, et
auparavant une ligne `new_region` également. Chaque ligne mesurait une API qui
n'existe pas ; toutes ont donc été supprimées plutôt que corrigées. Aucun
chiffre de remplacement n'est cité ici tant que personne n'aura exécuté la comparaison sur
l'arène réellement livrée.

La structure de l'argument survit aux chiffres : une arène bat
l'allocation sur le tas par objet lorsque les objets sont petits et que la durée de vie
est bien délimitée, car elle échange N allocations et N estampilles CBGR contre
une seule réservation et un seul incrément de génération.

---

## Pièges courants {#pitfalls}

- **Ne conservez pas d'adresse après un `reset()` ou un `destroy()`.** Une
  référence estampillée avec l'ancienne génération échoue à la vérification CBGR au
  déréférencement suivant — c'est le fonctionnement normal de l'arène, pas un bogue à contourner.
- **`alloc` renvoie `0` en cas d'échec**, il ne renvoie pas de `Result`.
  Vérifiez cette valeur. `alloc_aligned` refuse en outre d'allouer plutôt que d'agrandir.
- **`restore` renvoie `false`** lorsqu'un `reset()` a invalidé
  l'instantané. Ne jetez pas ce `Bool`.
- **Les arènes ne sont pas sûres vis-à-vis des fils par défaut.** Utilisez
  `Shared<Mutex<GenerationalArena>>` si plusieurs tâches allouent dans la
  même arène.
- **N'utilisez pas une arène pour des données qui survivent au lot.** Les résultats
  qui s'échappent doivent être copiés vers du stockage `Heap`/`Shared` ordinaire
  avant la fin de l'arène.

---

## Voir aussi {#see-also}

- **[mem → arène](/fr/docs/stdlib/mem#generationalarena)**
- **[mem → le protocole d'allocateur](/fr/docs/stdlib/mem#allocator-protocol)** —
  ce qu'exige réellement `provide Allocator`.
- **[mem → capacités](/fr/docs/stdlib/mem#capabilities)** — les
  bits de capacité estampillés aux côtés de la génération.
- **[Performances](/fr/docs/guides/performance)** — quand utiliser des arènes.

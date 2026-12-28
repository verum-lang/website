---
title: "Arene per alberi sintattici del parser"
description: "Allocazione in blocco, deallocazione in blocco. Aggira il CBGR per singolo oggetto nei lavori delimitati alla singola richiesta."
locale: "it"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/it/docs/cookbook/arenas"
---

# Arene {#arenas}

Un'arena alloca in O(1) tramite avanzamento di un bump pointer, non libera
mai i singoli elementi e invalida ogni oggetto in un colpo solo con una
singola chiamata a `reset()`.

`GenerationalArena` **non** implementa `Drop`: la memoria viene rilasciata
tramite una chiamata esplicita a `destroy()`, mentre `reset()` libera gli
eventuali chunk di crescita ritirati, mantiene attivo il buffer corrente per
il riutilizzo e incrementa la generazione. Nessuna delle due operazioni
avviene automaticamente quando un binding esce dallo scope.

**Quando ricorrere a un'arena:**

- Alberi sintattici all'interno di un singolo parsing.
- Oggetti del game loop all'interno di un singolo frame.
- Allocazione delimitata alla singola richiesta dentro una richiesta HTTP.
- Qualsiasi cosa con un «tempo di vita a batch» ben definito.

---

## Avvio rapido {#quick-start}

Alloca byte da una `GenerationalArena` espandibile, verifica la proprietà del
puntatore e il conteggio delle allocazioni, invalida l'intero batch in O(1)
tramite `reset()` e rilascia i buffer sottostanti con `destroy()`:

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

:::caution{title="È un'arena di byte, non una slotmap"}
`GenerationalArena` **non è generica**, e non esistono `ArenaHandle<T>`,
`insert`, `get`, `get_mut` o `remove`. È un allocatore bump su chunk di
byte: `alloc` restituisce un **indirizzo** grezzo (`Int`), e un unico
contatore di generazione condiviso invalida contemporaneamente ogni
riferimento pendente al momento di `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena a dimensione fissa (senza crescita):
let mut fixed = GenerationalArena.new(4096);       // capacità in BYTE

// Arena espandibile con pinning a chunk illimitato (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 in caso di fallimento
let aligned = arena.alloc_aligned(64, 32);         // nessuna crescita automatica su questo percorso

arena.used()        // byte allocati su tutti i chunk attivi
arena.capacity()    // capacità in byte su tutti i chunk attivi
arena.remaining()   // byte rimanenti nel chunk attivo prima della crescita
arena.alloc_count() // allocazioni individuali dall'ultimo reset
arena.generation()  // lo stampo per un ThinRef dentro questa arena
arena.contains_ptr(addr)                           // controlla chunk attivi + ritirati
```

Quando il chunk attivo di un'arena espandibile si riempie, `alloc` usa una
**crescita con pinning a chunk**: alloca un nuovo chunk azzerato e fissa sul
posto il chunk precedente anziché ricollocare o liberare la memoria
precedente. I puntatori grezzi esistenti e gli handle interni di regione
rimangono quindi validi ai loro indirizzi esatti durante la crescita, finché
non vengono riavvolti da `restore()`, invalidati da `reset()` o liberati da
`destroy()`. Impostare `max_capacity = 0` in `ArenaConfig.custom` consente
una crescita illimitata; qualsiasi `max_capacity` positivo limita la capacità
totale combinata su tutti i chunk attivi.

`alloc_aligned` **non** attiva la crescita automatica: restituisce `0` se
l'allocazione allineata supera la capacità del chunk attivo, perché i chunk
appena allocati garantiscono solo l'allineamento base `ARENA_ALIGNMENT`
(8 byte) anziché allineamenti arbitrari richiesti dal chiamante. Dimensiona
in anticipo un'arena che necessita di un allineamento maggiore:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

La generazione è ciò che rende un puntatore obsoleto *rilevabile* anziché
silenziosamente pendente. `arena.generation()` è il valore da imprimere in
un `ThinRef` costruito sulla memoria dell'arena, così che dopo un `reset()`
il controllo CBGR su quel riferimento fallisca con `UseAfterFreeError` invece
di leggere byte riciclati.

```verum
arena.reset();      // libera i chunk ritirati, riporta `used` del chunk attivo a 0,
                    // mantiene il buffer attivo per il riutilizzo e incrementa la generazione
arena.destroy();    // libera tutti i chunk (ritirati + attivi)
```

---

## Allocazione delimitata dal contesto {#context-scoped-allocation}

`GenerationalArena` **non** implementa `Allocator`, quindi non può essere
legata ad `AllocationContext`. L'allocatore bump che implementa `Allocator`
è `MemStackAllocator` — i quattro implementatori di `Allocator` sono
`GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` e
`MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` è uno STATEMENT, non un'espressione: il blocco non ha valore,
    // quindi il risultato esce tramite un binding dichiarato all'esterno.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // riavvolgimento O(1) per il parsing successivo
    Result.Ok(ast.unwrap())
}
```

All'interno del blocco `provide`, le funzioni che dichiarano
`using [AllocationContext]` instradano le proprie allocazioni attraverso
`bump`. Fuori dal blocco, riprende il provider che lo racchiude.
`bump.bytes_used()` e `bump.peak()` indicano quanta parte della riserva è
stata effettivamente consumata dal batch.

---

## Scope annidati — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

La delimitazione dello scope dell'arena è esplicita anziché lessicale, e
l'annidamento si ottiene salvando e ripristinando uno snapshot:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // libera i chunk successivi al mark e riavvolge il bump pointer attivo
```

`restore` riavvolge attraverso i confini tra chunk se l'arena è cresciuta
dopo `mark`: libera il chunk attualmente attivo e gli eventuali chunk
ritirati più recenti, rende di nuovo attivo il chunk dello snapshot e
riporta indietro il suo bump pointer e `alloc_count`. `restore` restituisce
`Bool`, e restituisce **`false`** quando lo snapshot è obsoleto (arena
diversa, `reset()` o `destroy()` intermedi, oppure uno snapshot proveniente
da un ramo di riavvolgimento scartato). Controlla il valore di ritorno
anziché scartarlo: un risultato `false` significa che il rollback non è
avvenuto.

:::warning{title="restore è più debole di reset"}
`restore` riavvolge **senza** incrementare la generazione. I riferimenti
grezzi nell'intervallo riportato indietro diventano quindi non validi per
indirizzo (e i chunk liberati vengono demappati) pur restando **validi** per
generazione nei controlli CBGR. `reset()` è l'operazione che incrementa la
generazione e rende rilevabili i riferimenti obsoleti. Usa `restore` solo
quando nessun riferimento sfugge oltre il mark dello snapshot.
:::

---

## Pattern — parser con arena {#pattern-parser-with-arena}

Poiché l'arena lavora su byte e indirizzi, un albero tipizzato su di essa
si costruisce come qualsiasi albero basato su indici: i nodi vivono in una
`List`, e l'arena sostiene il tempo di vita del batch anziché i singoli
nodi. L'identità di un nodo che il parser passa in giro è un indice, non un
handle dell'arena.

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

Racchiudere quel parsing in `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
conferisce alle allocazioni sensibili al contesto un profilo da arena: una
sola riserva iniziale invece della configurazione CBGR per ogni allocazione,
e un riavvolgimento in O(1) alla fine. `NodeId` resta `Copy`, quindi
l'albero non porta annotazioni di lifetime.

---

## Prestazioni {#performance}

Un'arena supera l'allocazione su heap per singolo oggetto quando gli oggetti
sono piccoli e condividono un tempo di vita a batch ben delimitato: scambia
N allocazioni individuali e N header CBGR con allocazione bump-pointer su
chunk fissati contigui e un singolo incremento di generazione in `reset()`.
Esegui il benchmark del tuo carico di lavoro sul tuo livello di destinazione
(`verum bench`) per misurare il guadagno rispetto alla memorizzazione con
`Heap<T>` e `List<T>`.

---

## Insidie {#pitfalls}

- **Non mantenere un indirizzo oltre un `reset()` o un `destroy()`.** Un
  riferimento marcato con la vecchia generazione fallisce il controllo CBGR
  alla dereferenziazione successiva — è l'arena che fa il suo dovere, non un
  bug da aggirare.
- **`alloc` restituisce `0` in caso di fallimento** anziché un `Result`.
  Controlla sempre `0`. Le configurazioni espandibili crescono tramite
  pinning a chunk senza spostare le allocazioni precedenti; `alloc_aligned`
  non cresce mai e restituisce `0` se il chunk attivo non può contenere la
  richiesta allineata.
- **`restore` restituisce `false`** quando uno snapshot è obsoleto (ad
  esempio dopo `reset()` o un ramo di riavvolgimento scartato) e libera i
  chunk allocati dopo lo snapshot senza incrementare la generazione. Non
  scartare quel `Bool`.
- **Chiama `destroy()` esplicitamente.** `GenerationalArena` non ha
  alcuna implementazione di `Drop`.
- **Le arene non sono thread-safe per impostazione predefinita.** Usa
  un'arena per thread oppure proteggi l'accesso condiviso con
  `Shared<Mutex<GenerationalArena>>`.
- **Non usare un'arena per dati che sopravvivono al batch.** I risultati che
  sfuggono devono essere copiati nella normale memoria `Heap`/`Shared` prima
  che l'arena venga azzerata o terminata.

---

## Vedi anche {#see-also}

- **[mem → arena](/it/docs/stdlib/mem#generationalarena)**
- **[mem → il protocollo dell'allocatore](/it/docs/stdlib/mem#allocator-protocol)** —
  cosa richiede davvero `provide AllocationContext`.
- **[mem → capability](/it/docs/stdlib/mem#capabilities)** — i bit di
  capability impressi accanto alla generazione.
- **[Prestazioni](/it/docs/guides/performance)** — quando usare le arene.

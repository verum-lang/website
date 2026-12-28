---
title: "Arenas para árvores de análise sintática"
description: "Alocação e liberação em lote. Contorne o CBGR por objeto em trabalhos com escopo de requisição."
locale: "pt-br"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/pt-br/docs/cookbook/arenas"
---

# Arenas {#arenas}

Uma arena aloca em O(1) por avanço de ponteiro (*bump-pointer*), nunca libera
itens individuais e invalida todos os objetos de uma só vez em uma única
chamada a `reset()`.

`GenerationalArena` **não** implementa `Drop`: a memória é liberada
por um `destroy()` explícito, enquanto `reset()` libera quaisquer blocos
de crescimento desativados, mantém o buffer ativo para reutilização e incrementa
a geração. Nenhuma das duas ações ocorre automaticamente quando um vínculo sai de escopo.

**Quando recorrer a uma arena:**

- Árvores de análise sintática dentro de uma única análise (*parse*).
- Objetos do laço de jogo dentro de um único quadro (*frame*).
- Alocação com escopo de requisição dentro de uma única requisição HTTP.
- Qualquer coisa com um "tempo de vida em lote" bem definido.

---

## Início rápido {#quick-start}

Aloque bytes a partir de uma `GenerationalArena` expansível, confirme a posse do
ponteiro e a contagem de alocações, invalide todo o lote em O(1) via `reset()` e
libere os buffers subjacentes com `destroy()`:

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

:::caution{title="É uma arena de bytes, não um slotmap"}
`GenerationalArena` **não é genérica**, e não há `ArenaHandle<T>`,
`insert`, `get`, `get_mut` ou `remove`. É um alocador *bump* sobre blocos
de bytes: `alloc` retorna um **endereço** bruto (`Int`), e um único contador
de geração compartilhado invalida todas as referências pendentes de uma só vez
ao chamar `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena de tamanho fixo (sem crescimento):
let mut fixed = GenerationalArena.new(4096);       // capacidade em BYTES

// Arena expansível com fixação em blocos ilimitada (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 em caso de falha
let aligned = arena.alloc_aligned(64, 32);         // sem crescimento automático neste caminho

arena.used()        // bytes alocados em todos os blocos ativos
arena.capacity()    // capacidade em bytes em todos os blocos ativos
arena.remaining()   // bytes restantes no bloco ativo antes do crescimento
arena.alloc_count() // alocações individuais desde o último reset
arena.generation()  // o carimbo para uma ThinRef nesta arena
arena.contains_ptr(addr)                           // verifica blocos ativos + desativados
```

Quando o bloco ativo de uma arena expansível enche, `alloc` usa **crescimento
com fixação em blocos** (*chunked pinning growth*): ele aloca um novo bloco zerado
e fixa o bloco anterior no lugar em vez de realocar ou liberar a memória anterior.
Ponteiros brutos existentes e manipuladores de região internos permanecem, portanto,
válidos em seus endereços exatos durante o crescimento até serem retrocedidos por
`restore()`, invalidados por `reset()` ou liberados por `destroy()`. Definir
`max_capacity = 0` em `ArenaConfig.custom` permite crescimento ilimitado; qualquer
`max_capacity` positivo limita a capacidade total combinada em todos os blocos ativos.

`alloc_aligned` **não** dispara crescimento automático: ele retorna `0` se a
alocação alinhada exceder a capacidade do bloco ativo, porque blocos recém-alocados
garantem apenas alinhamento base `ARENA_ALIGNMENT` (8 bytes), e não alinhamentos
arbitrários do chamador. Dimensione antecipadamente uma arena que exija alinhamento
maior:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

A geração é o que torna um ponteiro obsoleto *detectável*, em vez de
ficar silenciosamente pendente (*dangling*). `arena.generation()` é o valor
para carimbar em uma `ThinRef` construída sobre a memória da arena, de modo que,
após um `reset()`, a verificação CBGR nessa referência falhe com `UseAfterFreeError`
em vez de ler bytes reciclados.

```verum
arena.reset();      // libera blocos desativados, retrocede `used` do bloco ativo para 0,
                    // mantém o buffer ativo para reutilização e incrementa a geração
arena.destroy();    // libera todos os blocos (desativados + ativos)
```

---

## Alocação com escopo de contexto {#context-scoped-allocation}

`GenerationalArena` **não** implementa `Allocator`, portanto não pode ser
vinculada a `AllocationContext`. O alocador *bump* que implementa `Allocator`
é `MemStackAllocator` — os quatro implementadores de `Allocator` são
`GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` e `MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` é uma INSTRUÇÃO, não uma expressão: o bloco não tem valor,
    // portanto o resultado sai por meio de um vínculo declarado fora dele.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // retrocesso O(1) para a próxima análise
    Result.Ok(ast.unwrap())
}
```

Dentro do bloco `provide`, funções que declaram `using [AllocationContext]`
direcionam suas alocações através de `bump`. Fora do bloco, o provedor envolvente
é retomado. `bump.bytes_used()` e `bump.peak()` informam quanto da reserva o
lote realmente consumiu.

---

## Escopos aninhados — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

O escopo de arena é explícito em vez de léxico, e o aninhamento vem de
salvar e restaurar um *snapshot*:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // libera blocos pós-marca e retrocede o ponteiro ativo
```

`restore` retrocede através de fronteiras de blocos se a arena cresceu após `mark`:
ele libera o bloco ativo atual e quaisquer blocos desativados mais recentes, torna
o bloco do *snapshot* ativo novamente e retrocede seu ponteiro *bump* e
`alloc_count`. `restore` retorna `Bool`, e retorna **`false`** quando o *snapshot*
está obsoleto (arena diferente, `reset()` ou `destroy()` interveniente, ou um
*snapshot* de um ramo de retrocesso descartado). Verifique o valor de retorno em
vez de descartá-lo: um resultado `false` significa que o retrocesso não ocorreu.

:::warning{title="restore é mais fraco que reset"}
`restore` retrocede **sem** incrementar a geração. Referências brutas para
o intervalo retrocedido tornam-se, portanto, inválidas em endereço (e blocos
liberados são desmapeados), enquanto permanecem **válidas** em geração para
verificações CBGR. `reset()` é a operação que incrementa a geração e torna
referências obsoletas detectáveis. Use `restore` apenas quando nenhuma referência
escapar através da marca do *snapshot*.
:::

---

## Padrão — analisador sintático com arena {#pattern-parser-with-arena}

Como a arena lida com bytes e endereços, uma árvore tipada sobre ela é
construída da mesma forma que qualquer árvore baseada em índices: os nós vivem
em uma `List`, e a arena sustenta o tempo de vida do lote em vez dos nós
individuais. A identidade do nó que um analisador passa adiante é um índice,
não um manipulador de arena.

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

Envolver essa análise em `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
confere às alocações cientes de contexto um perfil em formato de arena: uma
reserva antecipada em vez de configuração de CBGR por alocação, e um retrocesso
em O(1) ao final. `NodeId` permanece `Copy`, de modo que a árvore não carrega
anotações de tempo de vida.

---

## Desempenho {#performance}

Uma arena supera a alocação no heap por objeto quando os objetos são pequenos e
compartilham um tempo de vida em lote bem delimitado: ela troca N alocações
individuais e N cabeçalhos CBGR por alocação *bump-pointer* em blocos fixados
contíguos e um único incremento de geração em `reset()`. Faça *benchmark* da sua
carga de trabalho no nível de destino (`verum bench`) para medir o ganho em
relação ao armazenamento em `Heap<T>` e `List<T>`.

---

## Armadilhas {#pitfalls}

- **Não retenha um endereço após um `reset()` ou `destroy()`.** Uma
  referência carimbada com a geração antiga falha na verificação CBGR na
  próxima desreferenciação — isso é a arena funcionando, não um bug a contornar.
- **`alloc` retorna `0` em caso de falha** em vez de um `Result`. Sempre verifique
  por `0`. Configurações expansíveis crescem via fixação em blocos sem mover
  alocações anteriores; `alloc_aligned` nunca cresce e retorna `0` se o bloco
  ativo não comportar a requisição alinhada.
- **`restore` retorna `false`** quando um *snapshot* está obsoleto (por exemplo,
  após `reset()` ou um ramo de retrocesso descartado) e libera blocos alocados
  após o *snapshot* sem incrementar a geração. Não descarte esse `Bool`.
- **Chame `destroy()` explicitamente.** `GenerationalArena` não possui
  implementação de `Drop`.
- **Arenas não são *thread-safe* por padrão.** Use uma arena por thread ou
  proteja o acesso compartilhado com `Shared<Mutex<GenerationalArena>>`.
- **Não use uma arena para dados que sobrevivem ao lote.** Resultados
  que escapam devem ser copiados para armazenamento comum `Heap`/`Shared`
  antes que a arena seja reiniciada ou encerrada.

---

## Veja também {#see-also}

- **[mem → arena](/pt-br/docs/stdlib/mem#generationalarena)**
- **[mem → o protocolo alocador](/pt-br/docs/stdlib/mem#allocator-protocol)** —
  o que `provide AllocationContext` realmente exige.
- **[mem → capacidades](/pt-br/docs/stdlib/mem#capabilities)** — os
  bits de capacidade carimbados junto à geração.
- **[Desempenho](/pt-br/docs/guides/performance)** — quando usar arenas.

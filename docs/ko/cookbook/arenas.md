---
title: "파서 트리를 위한 아레나"
description: "일괄 할당하고 일괄 해제합니다. 요청 범위 작업에서 객체별 CBGR을 우회합니다."
locale: "ko"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/ko/docs/cookbook/arenas"
---

# 아레나 {#arenas}

아레나는 범프 포인터(bump-pointer) 전진으로 O(1) 시간에 할당하며, 개별 항목을 해제하지 않고 단 한 번의 `reset()` 호출로 모든 객체를 한꺼번에 무효화합니다.

`GenerationalArena`는 `Drop`을 구현하지 **않습니다**: 메모리는 명시적인 `destroy()` 호출로 해제되며, `reset()`은 퇴역(retired) 확장 청크를 해제하고 활성 버퍼를 재사용하기 위해 유지한 채 세대(generation)를 증가시킵니다. 바인딩이 스코프를 벗어나더라도 두 동작 모두 자동으로 실행되지 않습니다.

**아레나를 사용해야 하는 경우:**

- 단일 파싱 과정 내의 파스 트리.
- 단일 프레임 내의 게임 루프 객체.
- 단일 HTTP 요청 내의 요청 범위 할당.
- 명확한 "배치 수명(batch lifetime)"을 가지는 모든 작업.

---

## 빠른 시작 {#quick-start}

확장 가능한 `GenerationalArena`에서 바이트를 할당하고, 포인터 소유권과 할당 횟수를 확인한 뒤, `reset()`으로 전체 배치를 O(1)에 무효화하고 `destroy()`로 기반 버퍼를 해제합니다:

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

:::caution{title="슬롯맵이 아닌 바이트 아레나입니다"}
`GenerationalArena`는 **제네릭이 아니며**, `ArenaHandle<T>`, `insert`, `get`, `get_mut`, `remove`가 없습니다. 바이트 청크 위에서 동작하는 범프 할당기입니다: `alloc`은 원시 **주소**(`Int`)를 반환하며, `reset()` 시 단일 공유 세대 카운터가 남아 있는 모든 참조를 한 번에 무효화합니다.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// 고정 크기 아레나(확장 없음):
let mut fixed = GenerationalArena.new(4096);       // 바이트 단위 용량

// 무제한 청크 고정(chunked pinning) 기반 확장형 아레나(max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 실패 시 0 반환
let aligned = arena.alloc_aligned(64, 32);         // 이 경로에서는 자동 확장 없음

arena.used()        // 모든 활성 청크에 걸쳐 할당된 바이트 수
arena.capacity()    // 모든 활성 청크에 걸친 바이트 용량
arena.remaining()   // 확장 전 활성 청크에 남은 바이트 수
arena.alloc_count() // 마지막 reset 이후 개별 할당 횟수
arena.generation()  // 이 아레나를 가리키는 ThinRef용 스탬프
arena.contains_ptr(addr)                           // 활성 + 퇴역 청크 검사
```

확장 가능한 아레나의 활성 청크가 가득 차면, `alloc`은 **청크 고정 확장(chunked pinning growth)** 을 사용합니다. 즉, 기존 메모리를 재배치하거나 해제하지 않고 새 0으로 초기화된 청크를 할당한 뒤 이전 청크를 제자리에 고정합니다. 따라서 기존 원시 포인터와 내부 영역 핸들은 `restore()`로 되감기거나 `reset()`으로 무효화되거나 `destroy()`로 해제될 때까지 확장을 거치더라도 정확한 주소에서 유효하게 유지됩니다. `ArenaConfig.custom`에서 `max_capacity = 0`을 설정하면 무제한 확장이 허용되며, 양의 `max_capacity`를 지정하면 모든 활성 청크의 총합 용량이 해당 값으로 제한됩니다.

`alloc_aligned`는 자동 확장을 트리거하지 **않습니다**: 새로 할당된 청크는 임의의 호출자 정렬이 아니라 `ARENA_ALIGNMENT`(8바이트) 기본 정렬만 보장하기 때문에, 정렬된 할당이 활성 청크의 용량을 초과하면 `0`을 반환합니다. 더 높은 정렬이 필요한 아레나는 처음부터 충분한 크기로 생성하십시오:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

세대(generation)는 오래된 포인터가 조용히 댕글링 상태로 남는 대신 *감지 가능하게* 만듭니다. `arena.generation()`은 아레나 메모리 위에 구축된 `ThinRef`에 찍는 값이며, 이를 통해 `reset()` 이후 해당 참조에 대한 CBGR(권한 기반 세대 참조) 검사가 재활용된 바이트를 읽는 대신 `UseAfterFreeError`로 실패하도록 합니다.

```verum
arena.reset();      // 퇴역 청크 해제, 활성 청크의 `used`를 0으로 되감기,
                    // 재사용을 위해 활성 버퍼 유지 및 세대 증가
arena.destroy();    // 모든 청크(퇴역 + 활성) 해제
```

---

## 컨텍스트 범위 할당 {#context-scoped-allocation}

`GenerationalArena`는 `Allocator`를 구현하지 **않으므로** `AllocationContext`에 바인딩할 수 없습니다. `Allocator`를 구현하는 범프 할당기는 `MemStackAllocator`이며, `Allocator`의 네 가지 구현체는 `GlobalAllocator`, `TieredAllocator`, `SimpleAllocator`, `MemStackAllocator`입니다.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide`는 표현식이 아니라 문장(STATEMENT)입니다: 블록에는 값이 없으므로
    // 결과는 블록 바깥에 선언된 바인딩을 통해 전달합니다.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // 다음 파싱을 위한 O(1) 되감기
    Result.Ok(ast.unwrap())
}
```

`provide` 블록 내부에서 `using [AllocationContext]`를 선언한 함수들은 할당을 `bump`로 라우팅합니다. 블록 바깥에서는 감싸고 있던 이전 프로바이더로 복원됩니다. `bump.bytes_used()`와 `bump.peak()`는 배치가 예약된 메모리 중 실제로 얼마나 소비했는지 보고합니다.

---

## 중첩 범위 — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

아레나 범위 지정은 어휘적(lexical)이지 않고 명시적이며, 중첩은 스냅샷을 저장하고 복원함으로써 이루어집니다:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // 스냅샷 이후 청크를 해제하고 활성 범프 포인터를 되감음
```

`mark` 이후에 아레나가 확장된 경우 `restore`는 청크 경계를 넘어 되감습니다. 즉, 현재 활성 청크와 그보다 새로 생성된 퇴역 청크들을 해제하고, 스냅샷의 청크를 다시 활성 상태로 만든 뒤, 범프 포인터와 `alloc_count`를 롤백합니다. `restore`는 `Bool`을 반환하며, 스냅샷이 오래된 경우(다른 아레나, 중간에 호출된 `reset()` 또는 `destroy()`, 혹은 폐기된 되감기 분기의 스냅샷) **`false`**를 반환합니다. 반환값을 버리지 말고 반드시 확인하십시오. `false` 결과는 롤백이 일어나지 않았음을 의미합니다.

:::warning{title="restore는 reset보다 약합니다"}
`restore`는 세대를 증가시키지 **않고** 되감습니다. 따라서 롤백된 구간을 가리키는 원시 참조는 주소상 무효화되고(해제된 청크는 매핑 해제됨) CBGR(권한 기반 세대 참조) 검사에서는 여전히 세대상 **유효**한 상태로 남습니다. 세대를 증가시켜 오래된 참조를 감지 가능하게 만드는 연산은 `reset()`입니다. 스냅샷 마크 바깥으로 참조가 이스케이프하지 않는 경우에만 `restore`를 사용하십시오.
:::

---

## 패턴 — 아레나를 활용한 파서 {#pattern-parser-with-arena}

아레나는 바이트와 주소를 다루므로, 그 위에 올리는 타입 지정 트리는 다른 인덱스 기반 트리와 같은 방식으로 구성합니다. 노드는 `List`에 저장하고, 아레나는 개별 노드가 아니라 배치 수명을 뒷받침합니다. 파서가 주고받는 노드 식별자는 아레나 핸들이 아니라 인덱스입니다.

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

이 파싱 과정을 `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`로 감싸면 컨텍스트 인식 할당이 아레나 형태의 프로파일을 갖게 됩니다. 할당마다 CBGR을 설정하는 대신 처음에 한 번만 예약하고, 끝날 때 O(1)로 되감습니다. `NodeId`는 `Copy`로 유지되므로 트리에 수명 주석이 필요하지 않습니다.

---

## 성능 {#performance}

객체가 작고 명확한 배치 수명을 공유할 때 아레나는 객체별 힙 할당보다 뛰어납니다. N번의 개별 할당과 N개의 CBGR 헤더를 연속된 고정 청크에 대한 범프 포인터 할당과 `reset()` 시 단 한 번의 세대 증가로 대체하기 때문입니다. `Heap<T>` 및 `List<T>` 저장소 대비 실제 이득을 측정하려면 대상 티어에서 워크로드를 벤치마크(`verum bench`)하십시오.

---

## 주의사항 {#pitfalls}

- **`reset()` 또는 `destroy()` 이후까지 주소를 보유하지 마십시오.** 이전 세대가 찍힌 참조는 다음 역참조 시 CBGR 검사에 실패합니다. 이는 우회해야 할 버그가 아니라 아레나가 정상적으로 동작하고 있다는 뜻입니다.
- **`alloc`은 실패 시 `Result` 대신 `0`을 반환합니다.** 항상 `0`인지 확인하십시오. 확장형 구성은 이전 할당을 이동하지 않고 청크 고정으로 확장하며, `alloc_aligned`는 절대 확장하지 않고 활성 청크가 정렬된 요청을 수용할 수 없으면 `0`을 반환합니다.
- **`restore`는 스냅샷이 오래된 경우(예: `reset()` 이후 또는 폐기된 되감기 분기) `false`를 반환**하며, 세대를 증가시키지 않고 스냅샷 이후에 할당된 청크들을 해제합니다. 반환된 `Bool`을 무시하지 마십시오.
- **`destroy()`를 명시적으로 호출하십시오.** `GenerationalArena`에는 `Drop` 구현이 없습니다.
- **아레나는 기본적으로 스레드 안전하지 않습니다.** 스레드마다 아레나를 하나씩 두거나 `Shared<Mutex<GenerationalArena>>`로 공유 접근을 보호하십시오.
- **배치 수명을 넘어 살아남는 데이터에는 아레나를 사용하지 마십시오.** 바깥으로 이스케이프하는 결과는 아레나가 리셋되거나 종료되기 전에 일반 `Heap`/`Shared` 저장소로 복사해야 합니다.

---

## 참고 {#see-also}

- **[mem → arena](/ko/docs/stdlib/mem#generationalarena)**
- **[mem → allocator 프로토콜](/ko/docs/stdlib/mem#allocator-protocol)** — `provide AllocationContext`가 실제로 요구하는 사항.
- **[mem → capabilities](/ko/docs/stdlib/mem#capabilities)** — 세대와 함께 기록되는 권한 비트.
- **[성능](/ko/docs/guides/performance)** — 아레나를 사용해야 하는 시점.

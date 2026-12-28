---
title: "Арени для дерев розбору"
description: "Масове виділення та масове звільнення пам'яті. Обхід пооб'єктного CBGR для задач у межах одного запиту."
locale: "uk"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/uk/docs/cookbook/arenas"
---

# Арени {#arenas}

Арена виділяє пам'ять за O(1) шляхом зсуву bump-вказівника, ніколи не звільняє
окремі елементи й інвалідує всі об'єкти водночас єдиним викликом `reset()`.

`GenerationalArena` **не** реалізує `Drop`: пам'ять звільняється явним
викликом `destroy()`, тоді як `reset()` звільняє всі виведені з обігу чанки
зростання, зберігає активний буфер для повторного використання і збільшує
покоління. Жодна з цих дій не відбувається автоматично при виході зв'язування
з області видимості.

**Коли варто використовувати арену:**

- Дерева розбору в межах одного синтаксичного аналізу.
- Об'єкти ігрового циклу в межах одного кадру.
- Виділення пам'яті, прив'язане до часу життя одного HTTP-запиту.
- Будь-що з чітко визначеним «пакетним часом життя».

---

## Швидкий старт {#quick-start}

Виділіть байти з розширюваної `GenerationalArena`, перевірте належність
вказівника та лічильник виділень, інвалідуйте всю партію за O(1) за допомогою
`reset()` і звільніть базові буфери через `destroy()`:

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

:::caution{title="Це байтова арена, а не slotmap"}
`GenerationalArena` **не є узагальненим типом**, і в ньому немає `ArenaHandle<T>`,
`insert`, `get`, `get_mut` чи `remove`. Це bump-алокатор поверх байтових чанків:
`alloc` повертає сиру **адресу** (`Int`), а єдиний спільний лічильник
покоління одночасно інвалідує всі активні посилання під час виклику `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Арена фіксованого розміру (без зростання):
let mut fixed = GenerationalArena.new(4096);       // місткість у БАЙТАХ

// Розширювана арена з необмеженим чанковим зростанням із закріпленням (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 у разі невдачі
let aligned = arena.alloc_aligned(64, 32);         // без автозростання на цьому шляху

arena.used()        // байти, виділені сумарно по всіх живих чанках
arena.capacity()    // байтова місткість по всіх живих чанках
arena.remaining()   // залишок байтів в активному чанку до зростання
arena.alloc_count() // окремі виділення з моменту останнього скидання
arena.generation()  // мітка покоління для ThinRef у цю арену
arena.contains_ptr(addr)                           // перевіряє активний + старі чанки
```

Коли активний чанк розширюваної арени заповнюється, `alloc` використовує
**чанкове зростання із закріпленням** (chunked pinning growth): він виділяє
новий обнулений чанк і закріплює попередній чанк на місці замість переміщення
чи звільнення попередньої пам'яті. Тому наявні сирі вказівники та внутрішні
дескриптори регіонів залишаються дійсними за своїми точними адресами під час
зростання, доки їх не буде відкочено через `restore()`, інвалідовано через
`reset()` або звільнено через `destroy()`. Значення `max_capacity = 0` у
`ArenaConfig.custom` дозволяє необмежене зростання; будь-яке додатне значення
`max_capacity` обмежує сумарну місткість усіх живих чанків.

`alloc_aligned` **не** запускає автозростання: він повертає `0`, якщо вирівняне
виділення перевищує місткість активного чанка, оскільки щойно виділені чанки
гарантують лише базове вирівнювання `ARENA_ALIGNMENT` (8 байтів), а не довільне
вирівнювання, запитане стороною виклику. Задавайте розмір арени, що потребує
вищого вирівнювання, заздалегідь:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Покоління — це те, що робить застарілий вказівник *виявним*, а не тихо
висячим. `arena.generation()` — це значення, яке вписується в `ThinRef`,
побудований поверх пам'яті арени, щоб після `reset()` перевірка CBGR для
цього посилання завершилася з `UseAfterFreeError`, замість того щоб
читати повторно використані байти.

```verum
arena.reset();      // звільняє виведені з обігу чанки, скидає `used` активного чанка до 0,
                    // зберігає активний буфер для повторного використання і збільшує покоління
arena.destroy();    // звільняє всі чанки (виведені з обігу + активний)
```

---

## Виділення в межах контексту {#context-scoped-allocation}

`GenerationalArena` **не** реалізує `Allocator`, тому його не можна прив'язати
до `AllocationContext`. Bump-алокатор, який реалізує `Allocator`, — це
`MemStackAllocator`: чотири типи, що реалізують `Allocator`, — це
`GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` та `MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 МіБ
    // `provide` — це ІНСТРУКЦІЯ, а не вираз: блок не має значення,
    // тому результат виходить через зв'язування, оголошене зовні.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // O(1) відкочування для наступного розбору
    Result.Ok(ast.unwrap())
}
```

Усередині блока `provide` функції, які оголошують `using [AllocationContext]`,
спрямовують свої виділення пам'яті через `bump`. Поза блоком відновлюється
зовнішній постачальник. `bump.bytes_used()` та `bump.peak()` повідомляють,
скільки із зарезервованого обсягу пакет фактично спожив.

---

## Вкладені області — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Область дії арени є явною, а не лексичною, і вкладеність забезпечується
збереженням та відновленням знімка:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // звільняє чанки після `mark` і відкочує активний bump-вказівник
```

`restore` відкочується крізь межі чанків, якщо арена зросла після `mark`:
метод звільняє поточний активний чанк і всі новіші виведені з обігу чанки,
знову робить активним чанк знімка та відкочує його bump-вказівник і
`alloc_count`. `restore` повертає `Bool`, і повертає **`false`**, коли знімок
застарілий (інша арена, проміжний виклик `reset()` або `destroy()`, чи знімок
із відкинутої гілки відкату). Перевіряйте повернуте значення замість того, щоб
ігнорувати його: `false` означає, що відкат не відбувся.

:::warning{title="restore слабший за reset"}
`restore` відкочує позицію **без** збільшення покоління. Таким чином, сирі
посилання на відкочений діапазон стають адресно-недійсними (а звільнені чанки
знімаються з відображення), але залишаються **дійсними** за поколінням для
перевірок CBGR. Саме `reset()` збільшує покоління й робить застарілі посилання
виявними. Використовуйте `restore` лише тоді, коли жодне посилання не виходить
за межі позначки знімка.
:::

---

## Патерн — парсер з ареною {#pattern-parser-with-arena}

Оскільки арена оперує байтами та адресами, типізоване дерево поверх неї
будується так само, як будь-яке індексне дерево: вузли живуть у `List`, а
арена обслуговує пакетний час життя, а не окремі вузли. Ідентифікатор
вузла, який передає парсер, — це індекс, а не дескриптор арени.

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

Обгортання цього розбору в `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
надає контекстним виділенням пам'яті профіль арени: одне резервування наперед
замість поалокаційного налаштування CBGR і відкочування за O(1) наприкінці.
`NodeId` залишається `Copy`, тож дерево не несе анотацій часу життя.

---

## Продуктивність {#performance}

Арена перевершує пооб'єктне виділення в купі, коли об'єкти малі й мають спільний
чітко окреслений пакетний час життя: вона обмінює N окремих виділень і N
заголовків CBGR на bump-виділення в неперервних закріплених чанках та одне
збільшення покоління під час `reset()`. Проведіть бенчмарк вашого навантаження
на цільовому рівні виконання (`verum bench`), щоб виміряти виграш порівняно зі
сховищем на основі `Heap<T>` і `List<T>`.

---

## Підводні камені {#pitfalls}

- **Не утримуйте адресу після `reset()` або `destroy()`.** Посилання,
  позначене старим поколінням, провалить перевірку CBGR під час наступного
  розіменування — це штатна робота арени, а не помилка, яку слід обходити.
- **`alloc` повертає `0` у разі невдачі**, а не `Result`. Завжди перевіряйте
  на `0`. Розширювані конфігурації зростають через чанкове закріплення без
  переміщення попередніх виділень; `alloc_aligned` ніколи не зростає й повертає
  `0`, якщо активний чанк не може вмістити вирівняний запит.
- **`restore` повертає `false`**, коли знімок застарілий (наприклад, після
  `reset()` або з відкинутої гілки відкату), і звільняє чанки, виділені після
  знімка, без збільшення покоління. Не відкидайте цей `Bool`.
- **Викликайте `destroy()` явно.** `GenerationalArena` не має реалізації `Drop`.
- **Арени типово не потокобезпечні.** Використовуйте по одній арені на потік
  або захищайте спільний доступ за допомогою `Shared<Mutex<GenerationalArena>>`.
- **Не використовуйте арену для даних, які живуть довше за пакет.**
  Результати, що виходять за межі пакета, потрібно скопіювати у звичайне
  сховище `Heap`/`Shared` до скидання або завершення роботи арени.

---

## Дивіться також {#see-also}

- **[mem → arena](/uk/docs/stdlib/mem#generationalarena)**
- **[mem → протокол алокатора](/uk/docs/stdlib/mem#allocator-protocol)** —
  що насправді вимагає `provide AllocationContext`.
- **[mem → повноваження](/uk/docs/stdlib/mem#capabilities)** — біти
  повноважень, що записуються поруч із поколінням.
- **[Продуктивність](/uk/docs/guides/performance)** — коли доречно
  використовувати арени.

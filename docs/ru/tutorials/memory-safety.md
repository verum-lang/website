---
sidebar_position: 10
title: Безопасность памяти (CBGR)
description: Реализуйте двусвязный список тремя способами, чтобы разобраться в ссылках Уровня 0, Уровня 1 и Уровня 2.
locale: "ru"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/ru/docs/tutorials/memory-safety"
---

# Руководство: Безопасность памяти с CBGR {#tutorial-memory-safety-with-cbgr}

CBGR (ссылки с поколениями и возможностями) — это система безопасности памяти в Verum. Вместо единой модели владения (как в Rust) или сборщика мусора (как в Go) CBGR предлагает **три уровня ссылок** с разными компромиссами между накладными расходами и гарантиями безопасности.

В этом руководстве мы разберём небольшой проект: **двусвязный список (DLL)**, реализованный тремя способами — по одному на каждый уровень. К концу вы увидите, когда уместен каждый из уровней и как компилятор автоматически повышает уровень ссылок.

**Время: 45 минут.**

**Предварительные требования:** [Hello, World](/ru/docs/getting-started/hello-world),
базовое знакомство с `&T`.

## Краткий обзор уровней ссылок {#the-reference-tiers-at-a-glance}

| Уровень   | Синтаксис       | Стоимость во время выполнения             | Кем обеспечивается инвариант         |
|-----------|-----------------|-------------------------------------------|--------------------------------------|
| Уровень 0 | `&T`            | целевой порог < 15 нс                     | Счётчик поколений CBGR               |
| Уровень 1 | `&checked T`    | 0 нс                                      | Анализ ускользания компилятора       |
| Уровень 2 | `&unsafe T`     | 0 нс                                      | Программист с `// SAFETY: …`         |

Нормативное описание см. в [language/references](/ru/docs/language/references).

## Шаг 1 — Настройка проекта {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Создайте `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Уровень 0 — везде обычные &T
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

У каждого узла двусвязного списка есть *две* связи (вперёд и назад) — классический случай, где графы указателей с единственным владельцем становятся неудобными. Хранение узлов во внутреннем `List<Node<T>>` с индексными связями оставляет владение единственным и однозначным, при этом каждый обход возвращает обычные ссылки Уровня 0 `&Node<T>` и `&T`.

## Шаг 2 — Уровень 0: управляемый двусвязный список {#step-2-tier-0-the-managed-dll}

Реализуйте `DllT0` по умолчанию в `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Свяжите модули в `src/main.vr`, чтобы проект собирался и запускался:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Запустите:

```bash
$ verum run
len = 3, sum = 60
```

Каждая `&self` и каждая `&Node<T>` в `node_iter` — это **ссылка Уровня 0**, защищённая проверкой поколения и эпохи CBGR (с целевым порогом < 15 нс). Для обхода двусвязного списка это защищает от use-after-free и инвалидации без ручных аннотаций времён жизни.

### Проверка сгенерированного кода {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Каждая ссылка, локальность которой удаётся доказать, **повышается до Уровня 1** бесплатно; для ссылок, оставленных на Уровне 0, указывается причина — здесь они ускользают за пределы области видимости. Отчёт строится по функциям и запускается для всего проекта, а не для одного файла.

## Шаг 3 — Уровень 1: явный `&checked` {#step-3-tier-1-explicit-checked}

Иногда нужно явно зафиксировать Уровень 1, чтобы сделать результаты анализа ускользания видимыми в сигнатуре:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` требует от анализа ускользания компилятора доказать, что ссылка не может покинуть свою область видимости. Если анализ ускользания не может доказать локальность, компиляция завершается с диагностикой; запустите `verum analyze --escape`, чтобы посмотреть, почему ссылка осталась на Уровне 0.

## Шаг 4 — Уровень 2: `&unsafe` и сырые указатели для пути с C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Чтобы получить раскладку двусвязного списка, компилирующуюся в C-ABI-совместимую структуру, опуститесь до сырых указателей (`*mut T`) и ссылок Уровня 2 `&unsafe`:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: вызывается при исключительном доступе к `self`; ни один внешний указатель
    //         не алиасит `self.head`; выделенные узлы освобождаются в `Drop` через `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: каждый узел в списке был выделен через `cbgr_alloc` и
            //         инициализирован с помощью `ptr_write`; `RawDll` единолично
            //         владеет каждым узлом, поэтому чтение вызывает деструктор `T`
            //         до освобождения блока памяти через `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Ссылки Уровня 2 `&unsafe T` / `&unsafe mut T` и сырые указатели `*const T` / `*mut T` не несут никаких проверок CBGR во время выполнения. Каждое разыменование требует блока `unsafe` или функции `unsafe fn`, а инвариант безопасности документируется комментариями `// SAFETY:`.

Используйте Уровень 2, когда:

- Вам нужна конкретная раскладка памяти (`@repr(C)`) для FFI.
- Вы реализуете низкоуровневую структуру данных (например, lock-free очередь), где именно проверку CBGR вы *стремитесь заменить*.
- Вы берёте доказательство безопасности на себя и можете чётко его сформулировать.

## Шаг 5 — Когда компилятор повышает уровень автоматически {#step-5-when-the-compiler-promotes-automatically}

Проход CBGR в компиляторе Verum выполняет анализ ускользания для каждой ссылки `&T`. Если ссылка не может покинуть область видимости объемлющей функции, она незаметно повышается до Уровня 1:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // автоматически Уровень 1
    *r
}                            // r не может ускользнуть — 0 нс
```

в отличие от:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // ускользание — но через перемещение, а не заимствование
}
```

или:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // ОТКЛОНЕНО — &x ускользает, x уничтожается
}                            // компилятор перехватывает это
```

Причины повышения и отклонения компилятор выводит по команде `verum analyze --escape`.

## Шаг 6 — Сборка и бенчмарк {#step-6-build-and-benchmark}

Подключите все три уровня в `src/main.vr` вместе с модульным тестом и
бенчмарком, чтобы `verum run`, `verum test` и `verum bench` проверяли
Уровень 0, Уровень 1 (`sum_t1`) и Уровень 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` находится в исключительном владении `main`; узлы освобождаются через `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Настройте политику CBGR проекта в `verum.toml` в секции `[runtime]` или переопределите её из CLI флагами `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Сравните три безопасных режима с помощью `verum build` и `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` оставляет каждую `&T` на Уровне 0 с проверкой CBGR во время выполнения (проектный потолок проверки < 15 нс).
- `mixed` (по умолчанию) автоматически повышает доказуемо не ускользающие ссылки до Уровня 1 (`0 нс`), оставляя ускользающие ссылки на Уровне 0.
- `checked` требует от анализа ускользания доказать безопасность каждой `&T` во время компиляции и отклоняет ссылки, которые нельзя повысить.

## Что вы узнали {#what-you-learned}

- **Уровень 0** (`&T`) — режим по умолчанию с проверкой поколения и эпохи CBGR во время выполнения (целевой порог < 15 нс), подходящий для обычного кода без ручных аннотаций времён жизни.
- **Уровень 1** (`&checked T`) — то, во что **компилируется** Уровень 0 при успешном анализе ускользания. Используйте явную запись, когда хотите гарантировать нулевые накладные расходы в сигнатуре функции.
- **Уровень 2** (`&unsafe T`) и сырые указатели (`*const T` / `*mut T`) — для FFI и низкоуровневого кода, где доказательство безопасности лежит на разработчике.
- **Проход CBGR** компилятора повышает ссылки везде, где это безопасно, и выводит отчёт через `verum analyze --escape`.
- Поле манифеста `[runtime].cbgr_mode` и флаги CLI `--refs` / `--cbgr` задают политику для каждой сборки или прогона бенчмарка.

## Дополнительное чтение {#further-reading}

- **[language/memory-model](/ru/docs/language/memory-model)** — концепция владения.
- **[language/references](/ru/docs/language/references)** — полный синтаксис и семантика ссылок.
- **[language/cbgr](/ru/docs/language/cbgr)** — устройство механизма CBGR.
- **[architecture/cbgr-internals](/ru/docs/architecture/cbgr-internals)** — устройство `ThinRef` / `FatRef`, семантика счётчика поколений.
- **[cookbook/references](/ru/docs/cookbook/references)** — практические рецепты работы со ссылками.
- **[cookbook/arenas](/ru/docs/cookbook/arenas)** — байтовые bump-арены с поблочным ростом с фиксацией блоков и поколенческим сбросом за O(1) как альтернатива поузловому выделению в куче.
- **[cookbook/shared-ownership](/ru/docs/cookbook/shared-ownership)** — `Shared<T>`, `Weak<T>`.

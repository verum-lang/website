---
sidebar_position: 10
title: Безопасность памяти (CBGR)
description: Реализуйте двусвязный список тремя способами, чтобы разобраться в ссылках Уровня 0, Уровня 1 и Уровня 2.
locale: "ru"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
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
| Уровень 0 | `&T`            | 1,2–1,7 нс (целевой порог ≤ 15 нс)        | Счётчик поколений CBGR               |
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
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // Уровень 0 — везде обычные &T
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

У каждого узла двусвязного списка есть *два* указателя (вперёд и назад) — классический случай, где владение неоднозначно.

## Шаг 2 — Уровень 0: управляемый двусвязный список {#step-2-tier-0-the-managed-dll}

Реализуйте `DllT0` по умолчанию:

```verum
// src/t0.vr
mount .self.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { head: Maybe.None, tail: Maybe.None, len: 0 }
    }

    public fn push_front(&mut self, value: T) {
        let new_node = Heap.new(Node {
            value,
            next: self.head.clone(),
            prev: Maybe.None,
        });

        if let Maybe.Some(old_head) = &self.head {
            old_head.as_mut().prev = Maybe.Some(new_node.clone());
        } else {
            self.tail = Maybe.Some(new_node.clone());
        }
        self.head = Maybe.Some(new_node);
        self.len += 1;
    }

    public fn iter(&self) -> impl Iterator<Item = &T> {
        gen{
            node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head.as_ref();
        while let Maybe.Some(n) = current {
            let node = n.as_ref();
            yield node;
            current = node.next.as_ref();
        }
    }
}
```

Запустите:

```bash
$ verum run
```

Каждая `&self` и каждая `&Node<T>` в `node_iter` — это **ссылка Уровня 0**, то есть 1,2–1,7 нс на разыменование. Для обхода двусвязного списка это вполне приемлемо: проверка поколения защищает от use-after-free и мутации в середине итерации.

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
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` обязывает компилятор доказать, что ссылка не может ускользнуть. Если анализ ускользания завершится неудачей, компиляция должна завершиться с диагностическим сообщением — пример вывода для этого случая был удалён с данной страницы, а не исправлен: каждый вывод вида `error[V####]: ... --> file:line:col`, проверенный на других страницах сайта, оказался выдуманным по формату (реальный вывод `verum verify` представляет собой пофункциональный отчёт с сырым контрпримером, а не диагностику с привязкой к строкам исходника — захваченный пример см. в [tooling → LSP](/ru/docs/tooling/lsp#diagnostics)), а конкретно этот случай не был воспроизведён независимо до обнаружения этой закономерности.

## Шаг 4 — Уровень 2: `&unsafe` для низкоуровневого пути {#step-4-tier-2-unsafe-for-the-raw-path}

Чтобы получить реализацию двусвязного списка, компилирующуюся в структуру с C-ABI-совместимой раскладкой, опуститесь на Уровень 2:

```verum
// src/t2.vr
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
        Self { head: null_mut(), tail: null_mut(), len: 0 }
    }

    // SAFETY: `value` должно быть валидным для чтения; вызывается только в режиме
    //         исключительного доступа; внешние ссылки на `self.head` отсутствуют.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let new_node: *mut RawNode<T> = alloc(layout) as *mut _;
        *new_node = RawNode { value, next: self.head, prev: null_mut() };

        if !self.head.is_null() {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}
```

Ссылки `&unsafe mut` не выполняют никаких проверок во время выполнения. Каждое разыменование должно находиться внутри блока `unsafe`, а инвариант безопасности документируется комментариями `// SAFETY:`.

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

Настройте три конфигурации сборки:

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # все ссылки остаются на Уровне 0

[profile.checked]
runtime.cbgr_mode = "checked"     # агрессивное повышение уровня

[profile.mixed]
runtime.cbgr_mode = "mixed"       # по умолчанию
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

Приведённые выше числа относятся к операции `push_front` целиком, а не к голой проверке ссылки — сама проверка занимает 1,2–1,7 нс, а 15 нс является проектным ПОТОЛКОМ, а не фактической стоимостью. Профиль `managed` всегда выполняет проверку; `mixed` устраняет проверку там, где безопасность доказана (поведение по умолчанию); `checked` требует от компилятора доказать безопасность каждой `&T` или завершить сборку ошибкой.

## Что вы узнали {#what-you-learned}

- **Уровень 0** (`&T`) — режим по умолчанию с проверкой безопасности за 1,2–1,7 нс, подходящий почти для всех задач.
- **Уровень 1** (`&checked T`) — то, во что **компилируется** Уровень 0 при успешном анализе ускользания. Используйте явную запись, когда хотите гарантировать нулевые накладные расходы в сигнатуре функции.
- **Уровень 2** (`&unsafe T`) — для FFI и низкоуровневого кода, где доказательство безопасности лежит на разработчике.
- **Проход CBGR** компилятора повышает ссылки везде, где это безопасно, и выводит отчёт через `verum analyze --escape`.
- Поле манифеста `[runtime].cbgr_mode` позволяет задавать политику для каждого профиля отдельно.

## Дополнительное чтение {#further-reading}

- **[language/memory-model](/ru/docs/language/memory-model)** — концепция владения.
- **[language/references](/ru/docs/language/references)** — полный синтаксис и семантика ссылок.
- **[language/cbgr](/ru/docs/language/cbgr)** — устройство механизма CBGR.
- **[architecture/cbgr-internals](/ru/docs/architecture/cbgr-internals)** — устройство `ThinRef` / `FatRef`, семантика счётчика поколений.
- **[cookbook/references](/ru/docs/cookbook/references)** — практические рецепты работы со ссылками.
- **[cookbook/arenas](/ru/docs/cookbook/arenas)** — типизированные арены как распространённая альтернатива двусвязным спискам.
- **[cookbook/shared-ownership](/ru/docs/cookbook/shared-ownership)** — `Shared<T>`, `Weak<T>`.

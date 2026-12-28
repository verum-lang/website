---
sidebar_position: 10
title: Безпека пам'яті (CBGR)
description: Реалізуйте двозв'язний список трьома способами, щоб зрозуміти посилання Рівня 0, Рівня 1 та Рівня 2.
locale: "uk"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/uk/docs/tutorials/memory-safety"
---

# Посібник: безпека пам'яті з CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — посилання з поколіннями та повноваженнями (Capability-Based Generational References) — це система
безпеки пам'яті Verum. Замість єдиної моделі володіння (як у Rust) чи
збирача сміття (як у Go), CBGR пропонує **три рівні посилань**
із різними компромісами між вартістю та гарантіями безпеки.

Цей посібник проводить через невеликий проєкт: **двозв'язний список
(DLL)**, реалізований трьома способами — по одному на кожен рівень. Наприкінці
ви побачите, коли доречний кожен рівень і як компілятор підвищує їх
автоматично.

**Час: 45 хвилин.**

**Передумови:** [Привіт, світе](/uk/docs/getting-started/hello-world),
базове знайомство з `&T`.

## Короткий огляд рівнів посилань {#the-reference-tiers-at-a-glance}

| Рівень   | Синтаксис       | Вартість під час виконання              | Хто гарантує інваріант             |
|----------|-----------------|-----------------------------------------|------------------------------------|
| Рівень 0 | `&T`            | < 15 нс (цільовий орієнтир)             | Лічильник поколінь CBGR            |
| Рівень 1 | `&checked T`    | 0 нс                                    | Аналіз втечі (escape analysis)     |
| Рівень 2 | `&unsafe T`     | 0 нс                                    | Ви, з коментарем `// SAFETY: …`    |

Повний нормативний довідник дивіться у [language/references](/uk/docs/language/references).

## Крок 1 — Налаштуйте проєкт {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Створіть `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // Рівень 0 — звичайні &T скрізь
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Двозв'язний список має *два* зв'язки на кожен вузол (уперед і назад) —
класичний приклад, де графи вказівників з одним власником стають незручними.
Зберігання вузлів у базовому `List<Node<T>>` з індексними зв'язками робить
володіння однозначним та одноосібним, тоді як кожен обхід видає звичайні
посилання Рівня 0 `&Node<T>` і `&T`.

## Крок 2 — Рівень 0: керований DLL {#step-2-tier-0-the-managed-dll}

Реалізуйте стандартний `DllT0` у `src/t0.vr`:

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

З'єднайте модулі разом у `src/main.vr`, щоб проєкт збирався і запускався:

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

Запустіть:

```bash
$ verum run
len = 3, sum = 60
```

Кожне `&self` і кожне `&Node<T>` у `node_iter` є **посиланням Рівня 0**,
захищеним перевіркою покоління та епохи CBGR (із цільовим орієнтиром < 15 нс).
Під час обходу DLL це захищає вас від використання після звільнення
(use-after-free) та інвалідації без потреби в ручних анотаціях часу життя.

### Перевірте згенерований код {#check-the-generated-code}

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

Кожне посилання, локальність якого аналіз може довести, **підвищується до Рівня 1**
безплатно; ті, що залишаються на Рівні 0, супроводжуються поясненням причини —
тут вони виходять за межі області видимості. Звіт формується по кожній функції
й працює для цілого проєкту, а не окремого файлу.

## Крок 3 — Рівень 1: явне `&checked` {#step-3-tier-1-explicit-checked}

Іноді потрібно явно зафіксувати Рівень 1, щоб зробити результат аналізу
втечі (escape analysis) видимим у сигнатурі:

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

`&checked DllT0<Int>` вимагає, щоб аналіз втечі (escape analysis) компілятора
довів, що посилання не може вийти за межі своєї області видимості. Якщо аналіз
втечі не може довести локальність, компіляція завершується діагностичною
помилкою; виконайте `verum analyze --escape`, щоб дізнатися, чому посилання
залишилося на Рівні 0.

## Крок 4 — Рівень 2: `&unsafe` та сирі вказівники для шляху C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Для розкладки DLL, що компілюється у структуру, сумісну з C-ABI, спустіться
до сирих вказівників (`*mut T`) і посилань Рівня 2 `&unsafe`:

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

    // SAFETY: викликається з ексклюзивним доступом до `self`; жодні зовнішні вказівники
    //         не псевдонімують `self.head`; виділені вузли звільняються в `Drop` через `cbgr_dealloc`.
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
            // SAFETY: кожен вузол у списку був виділений через `cbgr_alloc` та
            //         ініціалізований через `ptr_write`; `RawDll` ексклюзивно володіє
            //         кожним вузлом, тож його зчитування запускає деструктор `T` перед
            //         звільненням базового блока за допомогою `cbgr_dealloc`.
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

Посилання Рівня 2 `&unsafe T` / `&unsafe mut T` та сирі вказівники
`*const T` / `*mut T` не несуть жодних перевірок CBGR під час виконання. Кожне
розіменування вимагає блока `unsafe` або `unsafe fn`, а інваріант безпеки
слід документувати коментарями `// SAFETY:`.

Використовуйте Рівень 2, коли:

- Потрібна конкретна розкладка пам'яті (`@repr(C)`) для FFI.
- Ви реалізуєте низькорівневу структуру даних (наприклад, чергу без блокувань),
  де саме перевірку CBGR ви *намагаєтеся усунути*.
- Ви самі берете відповідальність за доведення безпеки й можете його чітко сформулювати.

## Крок 5 — Коли компілятор підвищує рівень автоматично {#step-5-when-the-compiler-promotes-automatically}

Прохід CBGR компілятора виконує аналіз втечі (escape analysis) для кожного `&T`. Якщо
посилання не може вийти за межі області видимості навколишньої функції, воно
автоматично й непомітно підвищується до Рівня 1:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // автоматично Рівень 1
    *r
}                            // r не може вийти за межі — 0 нс
```

порівняйте з:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // вихід за межі — але через переміщення, а не позичання
}
```

або:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // ВІДХИЛЕНО — &x виходить за межі, x знищується
}                            // компілятор перехоплює це
```

Причини підвищення або відхилення компілятор виводить за допомогою
`verum analyze --escape`.

## Крок 6 — Збірка та бенчмарк {#step-6-build-and-benchmark}

Підключіть усі три рівні у `src/main.vr` разом із модульним тестом і
бенчмарком, щоб `verum run`, `verum test` і `verum bench` перевіряли
Рівень 0, Рівень 1 (`sum_t1`) та Рівень 2 (`RawDll`):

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
    // SAFETY: `raw` перебуває у виключному володінні `main`; вузли звільняються через `Drop`.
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

Налаштуйте політику CBGR проєкту в `verum.toml` у секції `[runtime]` або
перевизначте її через CLI за допомогою `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Порівняйте три безпечні режими за допомогою `verum build` та `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` утримує кожне `&T` на Рівні 0 із валідацією CBGR під час виконання
  (спроєктованою з верхньою межею перевірки < 15 нс).
- `mixed` (за замовчуванням) автоматично підвищує до Рівня 1 (`0 нс`)
  посилання, для яких доведено відсутність виходу за межі області видимості,
  водночас залишаючи на Рівні 0 посилання, що виходять за її межі.
- `checked` вимагає, щоб аналіз втечі довів безпечність кожного `&T` під час
  компіляції, та відхиляє посилання, які неможливо підвищити.

## Чого ви навчилися {#what-you-learned}

- **Рівень 0** (`&T`) використовується за замовчуванням — валідація покоління
  та епохи CBGR під час виконання (цільовий орієнтир < 15 нс), придатна для
  коду загального призначення без ручних анотацій часу життя.
- **Рівень 1** (`&checked T`) — це те, у що **компілюється** Рівень 0, коли
  аналіз втечі (escape analysis) успішний. Використовуйте явну форму, якщо хочете
  гарантувати нульову вартість у сигнатурі функції.
- **Рівень 2** (`&unsafe T`) та сирі вказівники (`*const T` / `*mut T`)
  призначені для FFI та низькорівневого коду, де ви самі відповідаєте за
  доведення безпеки.
- **Прохід CBGR** у компіляторі підвищує рівень там, де це безпечно, і звітує про
  результат через `verum analyze --escape`.
- Поле маніфесту `[runtime].cbgr_mode` і прапорці CLI `--refs` / `--cbgr`
  обирають політику для кожної збірки чи запуску бенчмарків.

## Подальше читання {#further-reading}

- **[language/memory-model](/uk/docs/language/memory-model)** —
  опис моделі володіння.
- **[language/references](/uk/docs/language/references)** — повна
  граматика та семантика посилань.
- **[language/cbgr](/uk/docs/language/cbgr)** — механізм CBGR (посилання з поколіннями та повноваженнями).
- **[architecture/cbgr-internals](/uk/docs/architecture/cbgr-internals)** —
  розкладка `ThinRef` / `FatRef`, семантика лічильника поколінь.
- **[cookbook/references](/uk/docs/cookbook/references)** — орієнтовані на задачі
  рецепти роботи з посиланнями.
- **[cookbook/arenas](/uk/docs/cookbook/arenas)** — байтові bump-арени з
  чанковим зростанням із закріпленням і скиданням покоління за O(1), альтернатива
  повузловому виділенню в купі.
- **[cookbook/shared-ownership](/uk/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.

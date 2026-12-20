---
sidebar_position: 10
title: Безпека пам'яті (CBGR)
description: Реалізуйте двозв'язний список трьома способами, щоб зрозуміти посилання Рівня 0, Рівня 1 та Рівня 2.
locale: "uk"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "7d29e3f09f590e5c"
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
| Рівень 0 | `&T`            | 1,2–1,7 нс (≤ 15 нс цільовий орієнтир)  | Лічильник поколінь CBGR            |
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
    value: T,
    next:  Maybe<Heap<Node<T>>>,
    prev:  Maybe<Heap<Node<T>>>,
};

public type DllT0<T> is {       // Рівень 0 — звичайні &T скрізь
    head: Maybe<Heap<Node<T>>>,
    tail: Maybe<Heap<Node<T>>>,
    len:  Int,
};
```

Двозв'язний список має *два* вказівники на кожен вузол (уперед і
назад) — класичний приклад, де володіння неоднозначне.

## Крок 2 — Рівень 0: керований DLL {#step-2-tier-0-the-managed-dll}

Реалізуйте стандартний `DllT0`:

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

Запустіть:

```bash
$ verum run
```

Кожне `&self` і кожне `&Node<T>` у `node_iter` є **посиланням
Рівня 0** — 1,2–1,7 нс на одне розіменування. Для обходу DLL це цілком
прийнятно: перевірка покоління захищає від use-after-free та
мутації посеред ітерації.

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
public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for &v in list.iter() {
        total += v;
    }
    total
}
```

`&checked DllT0<Int>` змушує компілятор довести, що посилання
не може вийти за межі області видимості. Якщо аналіз втечі (escape analysis) не вдається,
очікується помилка компіляції з діагностикою — відповідний лістинг на цій сторінці було
вилучено, а не виправлено: кожен вивід формату `error[V####]: ...
--> file:line:col`, перевірений в інших матеріалах сайту,
виявився вигаданим за формою (реальний вивід `verum verify` — це
звіт по кожній функції з сирим контрприкладом, а не діагностика з прив'язкою до
рядка коду — дивіться [tooling → LSP](/uk/docs/tooling/lsp#diagnostics) для
зафіксованого прикладу), а конкретно цей приклад не відтворювався незалежно
до виявлення зазначеної розбіжності.

## Крок 4 — Рівень 2: `&unsafe` для низькорівневого шляху {#step-4-tier-2-unsafe-for-the-raw-path}

Для реалізації DLL, що компілюється у структуру, сумісну з C-ABI,
спустіться на Рівень 2:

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

    // SAFETY: `value` має бути придатним для читання; викликається лише в режимі
    //         ексклюзивного доступу; жодних зовнішніх посилань на `self.head` не існує.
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

Посилання `&unsafe mut` не несуть жодних перевірок під час виконання. Кожне
розіменування має бути в блоці `unsafe`, а інваріант безпеки слід
задокументувати коментарями `// SAFETY:`.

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

Налаштуйте три профілі збірки:

```toml
# verum.toml
[profile.managed]
runtime.cbgr_mode = "managed"     # усі посилання залишаються на Рівні 0

[profile.checked]
runtime.cbgr_mode = "checked"     # агресивне підвищення

[profile.mixed]
runtime.cbgr_mode = "mixed"       # за замовчуванням
```

```bash
$ verum build --profile managed --release
$ verum bench
   dll-push-front/managed  11.8 ns/op
   dll-push-front/mixed     7.4 ns/op
   dll-push-front/checked   4.2 ns/op
```

Наведені числа стосуються повної операції `push_front`, а не голої
перевірки посилання — сама перевірка триває 1,2–1,7 нс, а 15 нс
є проєктною МЕЖЕЮ, а не фактичною вартістю. Профіль `managed` завжди
виконує перевірку; `mixed` усуває її там, де безпека доведена (поведінка за замовчуванням);
`checked` змушує компілятор довести безпечність кожного `&T` або завершитися помилкою.

## Чого ви навчилися {#what-you-learned}

- **Рівень 0** (`&T`) використовується за замовчуванням — перевірка безпеки за 1,2–1,7 нс,
  придатна для більшості задач.
- **Рівень 1** (`&checked T`) — це те, у що **компілюється** Рівень 0, коли
  аналіз втечі (escape analysis) успішний. Використовуйте явну форму, якщо хочете
  гарантувати нульову вартість у сигнатурі функції.
- **Рівень 2** (`&unsafe T`) призначений для FFI та низькорівневого коду, де ви самі
  відповідаєте за доведення безпеки.
- **Прохід CBGR** у компіляторі підвищує рівень там, де це безпечно, і звітує про
  результат через `verum analyze --escape`.
- Поле маніфесту `[runtime].cbgr_mode` дозволяє обрати політику для кожного профілю.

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
- **[cookbook/arenas](/uk/docs/cookbook/arenas)** — типізовані арени,
  поширена альтернатива DLL.
- **[cookbook/shared-ownership](/uk/docs/cookbook/shared-ownership)** —
  `Shared<T>`, `Weak<T>`.

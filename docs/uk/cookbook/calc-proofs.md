---
title: "Написання невеликого доведення за допомогою `calc`"
description: "Екваціональні доведення, що читаються як алгебра — крок за кроком."
locale: "uk"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/uk/docs/cookbook/calc-proofs"
---

# Доведення з `calc` {#calc-proofs}

Блок `calc` доводить рівність, показуючи ланцюжок кроків, кожен із яких
обґрунтований тактикою або лемою. Він читається як домашнє завдання з алгебри.

### Найпростіший ланцюжок {#the-simplest-chain}

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a*a + 2*a*b + b*b {
    calc {
        (a + b) * (a + b)
      == { by distributivity }   (a + b) * a + (a + b) * b
      == { by distributivity }   a*a + b*a + a*b + b*b
      == { by commutativity }    a*a + a*b + a*b + b*b
      == { by arithmetic }       a*a + 2*a*b + b*b
    }
}
```

Кожне `==` — це крок. Конструкція `{ by … }` обґрунтовує переписування.

### Змішані відношення {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

Ланцюжок може поєднувати `==`, `<=`, `<`, `>=`, `>` (монотонних в одному
напрямку). Підсумкове відношення є **найслабшим** у ланцюжку.

### З іменованою лемою {#with-a-named-lemma}

```verum
lemma reverse_reverse<T>(xs: List<T>): xs.reversed().reversed() == xs {
    proof by induction xs {
        case []            => qed
        case [head, ..tail] => {
            calc {
                [head, ..tail].reversed().reversed()
              == { by unfold reversed }        (tail.reversed().concat([head])).reversed()
              == { by reverse_append_lemma} [head].concat(tail.reversed().reversed())
              == { by ih }                  [head].concat(tail)
              == { by unfold concat }          [head, ..tail]
            };
            qed
        }
    }
}
```

`by ih` посилається на індуктивну гіпотезу — доступно всередині
`induction`.

### Доведення суми перших n чисел {#sum-of-first-n-proof}

```verum
lemma sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum(0..=0)
              == { by unfold sum }    0
              == { by arithmetic } 0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum }    sum(0..=k) + (k+1)
              == { by ih }         k*(k+1)/2 + (k+1)
              == { by ring }       (k+1)*(k+2)/2
              == { by arithmetic } (k+1) * ((k+1) + 1) / 2
            }
        }
    }
}
```

### Іменовані тактики {#named-tactics}

Поширені тактики `by`:

| Тактика | Призначення |
|---|---|
| `by auto` | спробувати SMT + усе інше |
| `by omega` | лінійна цілочисельна арифметика |
| `by ring` | переписування за аксіомами кільця |
| `by simp [rules]` | переписування для спрощення |
| `by arithmetic` | псевдонім для `omega + ring` |
| `by def NAME` | розгорнути означення `NAME` |
| `by distributivity`, `by commutativity`, `by associativity` | алгебраїчні закони |
| `by ih` | індуктивна гіпотеза (всередині `induction`) |
| `by <lemma_name>` | посилання на раніше доведену лему |

### Навіщо потрібен `calc`? {#why-calc}

Порівняно з одиничним `by auto`:

- **Читабельність**: кожен крок документує *чому* — корисно під час перегляду коду.
- **Надійність**: якщо один крок не спрацьовує, ви точно знаєте, який саме.
- **Композиційність**: іменовані леми стають повторно використовуваними будівельними блоками.
- **Швидкість**: SMT розв'язує кожен крок окремо; невеликі кроки виконуються
  швидше за одну величезну ціль.

### Коли `calc` недостатньо {#when-calc-isn-t-enough}

- Доведення потребує розбору випадків → використовуйте `match` по
  виразу, що розбирається, всередині блока доведення.
- Потребує індукції → обгорніть у `by induction x { case ... => calc { ... } }`.
- Використовує екстенсіональність функцій → `by ext; calc { ... }`.
- Потребує міркувань вищого порядку → перейдіть до явних термів доведення.

### Дивіться також {#see-also}

- **[Верифікація → доведення](/uk/docs/verification/proofs)** — повна DSL
  тактик.
- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)**
  — інваріанти циклів + верифікація SMT на практиці.

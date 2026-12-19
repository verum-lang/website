---
title: Написание небольшого доказательства с помощью `calc`
description: Доказательства через цепочки равенств, которые читаются как алгебра — шаг за шагом.
locale: "ru"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "8cdd6a1e121817b9"
slug: "/ru/docs/cookbook/calc-proofs"
---

# Доказательства с `calc` {#calc-proofs}

Блок `calc` доказывает равенство, демонстрируя цепочку шагов, каждый из которых
обоснован тактикой или леммой. Это читается как алгебраическая выкладка.

### Простейшая цепочка {#the-simplest-chain}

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

Каждый `==` — это шаг. Конструкция `{ by … }` обосновывает преобразование.

### Смешанные отношения {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by refinement_bound } 10 + 1
      == { by arithmetic }       11
    }
}
```

Цепочка может смешивать `==`, `<=`, `<`, `>=`, `>` (монотонно в одном
направлении). Итоговое отношение — **наиболее слабое** в цепочке.

### С именованной леммой {#with-a-named-lemma}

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

`by ih` ссылается на предположение индукции — доступно внутри
`induction`.

### Доказательство суммы первых n чисел {#sum-of-first-n-proof}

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

### Именованные тактики {#named-tactics}

Часто используемые тактики `by`:

| Тактика | Применение |
|---|---|
| `by auto` | попробовать SMT и всё остальное |
| `by omega` | линейная целочисленная арифметика |
| `by ring` | переписывание по аксиомам кольца |
| `by simp [rules]` | упрощающее переписывание |
| `by arithmetic` | псевдоним для `omega + ring` |
| `by def NAME` | развернуть определение `NAME` |
| `by distributivity`, `by commutativity`, `by associativity` | алгебраические законы |
| `by ih` | предположение индукции (внутри `induction`) |
| `by <lemma_name>` | ссылка на ранее доказанную лемму |

### Зачем `calc`? {#why-calc}

По сравнению с одним общим `by auto`:

- **Читаемость**: каждый шаг документирует *почему* — полезно на ревью кода.
- **Надёжность**: если один шаг не проходит, вы точно знаете, какой именно.
- **Композиционность**: именованные леммы становятся переиспользуемыми строительными блоками.
- **Скорость**: SMT решает каждый шаг отдельно; маленькие шаги
  быстрее одной огромной цели.

### Когда `calc` недостаточно {#when-calc-isn-t-enough}

- Доказательство требует разбора случаев → используйте `match` по выражению внутри
  блока доказательства.
- Требуется индукция → оберните в `by induction x { case ... => calc { ... } }`.
- Используется функциональная экстенсиональность → `by ext; calc { ... }`.
- Требуются рассуждения высшего порядка → переходите к явным термам
  доказательств.

### См. также {#see-also}

- **[Верификация → доказательства](/ru/docs/verification/proofs)** — полный DSL
  тактик.
- **[Руководство по верифицированной структуре данных](/ru/docs/tutorials/verified-data-structure)**
  — инварианты циклов и SMT-верификация на практике.

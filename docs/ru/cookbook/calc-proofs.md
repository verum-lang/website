---
title: Написание небольшого доказательства с помощью calc
description: Доказательства через цепочки равенств, которые читаются как алгебра — шаг за шагом.
locale: "ru"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/ru/docs/cookbook/calc-proofs"
---

# Доказательства с `calc` {#calc-proofs}

Блок `calc` доказывает равенство или отношение порядка, демонстрируя цепочку
шагов, каждый из которых обоснован тактикой или леммой. Это читается как
алгебраическая выкладка.

## Быстрый старт {#quick-start}

Докажите разложение квадрата суммы шаг за шагом в блоке теоремы `calc` и
проверьте тождество на конкретных целых числах в `fn main()`:

```verum
theorem squaring(a: Int, b: Int): (a + b) * (a + b) == a * a + 2 * a * b + b * b {
    calc {
        (a + b) * (a + b)
      == { by distributivity } (a + b) * a + (a + b) * b
      == { by distributivity } a * a + b * a + a * b + b * b
      == { by commutativity }  a * a + a * b + a * b + b * b
      == { by arithmetic }     a * a + 2 * a * b + b * b
    }
}

fn main() {
    let a = 3;
    let b = 5;
    assert_eq((a + b) * (a + b), a * a + 2 * a * b + b * b);
    print(f"calc ok: {(a + b) * (a + b)}");
}
```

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

Каждый `==` — это шаг. Блок `{ by ... }` обосновывает преобразование (можно
также использовать постфиксную форму `== target by justification`).

### Смешанные отношения {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Цепочка может смешивать `==`, `<=`, `<`, `>=`, `>` (монотонно в одном
направлении). Итоговое отношение, устанавливаемое цепочкой, — **наиболее
слабое** из использованных.

### С именованной леммой {#with-a-named-lemma}

```verum
pure fn rev<T>(xs: List<T>) -> List<T> {
    match xs {
        [] => [],
        [head, ..tail] => rev(tail).concat([head]),
    }
}

lemma rev_involutive<T>(xs: List<T>): rev(rev(xs)) == xs {
    proof by induction xs {
        case [] => qed
        case [head, ..tail] => {
            calc {
                rev(rev([head, ..tail]))
              == { by unfold rev }           rev(rev(tail).concat([head]))
              == { by reverse_append_lemma } [head].concat(rev(rev(tail)))
              == { by IH }                   [head].concat(tail)
              == { by unfold concat }        [head, ..tail]
            };
            qed
        }
    }
}
```

`by IH` (или `by induction_hypothesis`) ссылается на предположение индукции
внутри доказательства с `induction`.

### Доказательство суммы первых n чисел {#sum-of-first-n-proof}

```verum
pure fn sum_to(n: Int { self >= 0 }) -> Int {
    if n == 0 { 0 } else { sum_to(n - 1) + n }
}

lemma sum_first_n(n: Int { self >= 0 }): sum_to(n) == n * (n + 1) / 2 {
    proof by induction n {
        case 0 => {
            calc {
                sum_to(0)
              == { by unfold sum_to } 0
              == { by arithmetic }    0 * (0 + 1) / 2
            }
        }
        case k + 1 => {
            calc {
                sum_to(k + 1)
              == { by unfold sum_to } sum_to(k) + (k + 1)
              == { by IH }            k * (k + 1) / 2 + (k + 1)
              == { by ring }          (k + 1) * (k + 2) / 2
              == { by arithmetic }    (k + 1) * ((k + 1) + 1) / 2
            }
        }
    }
}
```

### Именованные тактики {#named-tactics}

Часто используемые обоснования `by` на шагах `calc`:

| Тактика | Применение |
|---|---|
| `by auto` | запустить полную автоматическую лестницу верификации (тривиальное, структурное и формальное доказательство) |
| `by omega` | линейная целочисленная арифметика |
| `by ring` | переписывание по аксиомам кольца |
| `by field` | переписывание по аксиомам поля |
| `by simp [rules]` | упрощающее переписывание с необязательным списком лемм |
| `by arithmetic` | доказательство целочисленной арифметики средствами автоматического механизма доказательства |
| `by unfold NAME` | развернуть определение `NAME` (или просто `by definition` / `by def` без аргумента) |
| `by distributivity`, `by commutativity`, `by associativity` | алгебраические законы |
| `by precondition`, `by assumption` | закрыть шаг из предусловий или гипотез в области видимости |
| `by IH` | предположение индукции (внутри `induction`; псевдоним: `by induction_hypothesis`) |
| `by <lemma_name>` | ссылка на ранее доказанную лемму (сокращение для `by apply <lemma_name>`) |

### Зачем `calc`? {#why-calc}

По сравнению с одним общим `by auto`:

- **Читаемость**: каждый шаг документирует *почему* — полезно на ревью кода.
- **Надёжность**: если один шаг не проходит, вы точно знаете, какой именно шаг не прошёл.
- **Композиционность**: именованные леммы становятся переиспользуемыми строительными блоками.
- **Скорость**: движок формальной верификации проверяет каждый шаг отдельно;
  небольшие локальные шаги верифицируются быстрее одной монолитной цели.

### Когда `calc` недостаточно {#when-calc-isn-t-enough}

- Доказательство требует разбора случаев → используйте `proof by cases x { case ... => ... }`.
- Требуется индукция → оберните в `proof by induction x { case ... => calc { ... } }`.
- Требуются промежуточные факты → введите их с помощью `have h: P by ...;` перед
  блоком `calc`.
- Требуются равенство путей или рассуждения высшего порядка → комбинируйте `by cubical`,
  структурированные шаги доказательства или явные термы доказательств (`proof = ...`).

### См. также {#see-also}

- **[Верификация → доказательства](/ru/docs/verification/proofs)** — полный DSL
  тактик.
- **[Руководство по верифицированной структуре данных](/ru/docs/tutorials/verified-data-structure)**
  — инварианты циклов и формальная верификация на практике.

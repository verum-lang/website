---
title: "Написання невеликого доведення за допомогою calc"
description: "Екваціональні доведення, що читаються як алгебра — крок за кроком."
locale: "uk"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/uk/docs/cookbook/calc-proofs"
---

# Доведення з `calc` {#calc-proofs}

Блок `calc` доводить рівність або відношення порядку, показуючи ланцюжок
кроків, кожен із яких обґрунтований тактикою або лемою. Він читається як
домашнє завдання з алгебри.

## Швидкий старт {#quick-start}

Доведіть розклад бінома крок за кроком у блоці теореми `calc` і перевірте
тотожність на конкретних цілих числах у `fn main()`:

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

Кожне `==` — це крок. Блок `{ by ... }` обґрунтовує переписування (також можна
писати постфіксну форму `== target by justification`).

### Змішані відношення {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Ланцюжок може поєднувати `==`, `<=`, `<`, `>=`, `>` (монотонних в одному
напрямку). Підсумкове відношення, встановлене ланцюжком, є **найслабшим**
із використаних.

### З іменованою лемою {#with-a-named-lemma}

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

`by IH` (або `by induction_hypothesis`) посилається на індуктивну гіпотезу
всередині доведення `induction`.

### Доведення суми перших n чисел {#sum-of-first-n-proof}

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

### Іменовані тактики {#named-tactics}

Поширені обґрунтування `by` у кроках `calc`:

| Тактика | Призначення |
|---|---|
| `by auto` | запустити повну автоматизовану шкалу верифікації (тривіальне, структурне та формальне доведення) |
| `by omega` | лінійна цілочисельна арифметика |
| `by ring` | переписування за аксіомами кільця |
| `by field` | переписування за аксіомами поля |
| `by simp [rules]` | переписування для спрощення з необов'язковим списком лем |
| `by arithmetic` | доведення цілочисельної арифметики через автоматизований доводжувач |
| `by unfold NAME` | розгорнути означення `NAME` (або саме по собі `by definition` / `by def` без аргументу) |
| `by distributivity`, `by commutativity`, `by associativity` | алгебраїчні закони |
| `by precondition`, `by assumption` | закрити крок на основі передумов або гіпотез у поточній області видимості |
| `by IH` | індуктивна гіпотеза (всередині `induction`; псевдонім: `by induction_hypothesis`) |
| `by <lemma_name>` | посилання на раніше доведену лему (скорочення для `by apply <lemma_name>`) |

### Навіщо потрібен `calc`? {#why-calc}

Порівняно з одиничним `by auto`:

- **Читабельність**: кожен крок документує *чому* — корисно під час перегляду коду.
- **Надійність**: якщо один крок не спрацьовує, ви точно знаєте, який саме.
- **Композиційність**: іменовані леми стають повторно використовуваними будівельними блоками.
- **Швидкість**: рушій формальної верифікації доводить кожен крок окремо;
  невеликі локальні кроки верифікуються швидше за одну монолітну ціль.

### Коли `calc` недостатньо {#when-calc-isn-t-enough}

- Доведення потребує розбору випадків → використовуйте `proof by cases x { case ... => ... }`.
- Потребує індукції → обгорніть у `proof by induction x { case ... => calc { ... } }`.
- Потребує проміжних фактів → введіть їх через `have h: P by ...;` перед
  блоком `calc`.
- Потребує рівності шляхів або міркувань вищого порядку → поєднайте `by cubical`,
  структуровані кроки доведення або явні терми доведення (`proof = ...`).

### Дивіться також {#see-also}

- **[Верифікація → доведення](/uk/docs/verification/proofs)** — повна DSL
  тактик.
- **[Посібник із верифікованої структури даних](/uk/docs/tutorials/verified-data-structure)**
  — інваріанти циклів і формальна верифікація на практиці.

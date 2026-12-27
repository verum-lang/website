---
title: "calc ile küçük bir kanıt yazma"
description: "Cebir gibi okunan eşitlik ve sıralama kanıtları — adım adım."
locale: "tr"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/tr/docs/cookbook/calc-proofs"
---

# `calc` kanıtları {#calc-proofs}

Bir `calc` bloğu, her biri bir taktik veya yardımcı teorem (lemma) ile
gerekçelendirilmiş bir adımlar zinciri göstererek bir eşitlik veya sıralama
ilişkisini kanıtlar. Cebir ödevi gibi okunur.

## Hızlı Başlangıç {#quick-start}

İkili açılımı (binom açılımını) bir `calc` teorem bloğunda adım adım kanıtlayın
ve özdeşliği `fn main()` içinde somut tam sayılar üzerinde doğrulayın:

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

### En basit zincir {#the-simplest-chain}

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

Her `==` bir adımdır. `{ by ... }` bloğu yeniden yazımı gerekçelendirir (sonek
biçimini de yazabilirsiniz: `== target by justification`).

### Karma ilişkiler {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Bir zincir `==`, `<=`, `<`, `>=`, `>` ilişkilerini karıştırabilir (tek yönde
monoton). Zincir tarafından kurulan nihai ilişki, kullanılan **en gevşek**
ilişkidir.

### Adlandırılmış bir yardımcı teorem ile {#with-a-named-lemma}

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

`by IH` (veya `by induction_hypothesis`), bir `induction` kanıtı içinde
tümevarım hipotezine başvurur.

### İlk n sayının toplamı kanıtı {#sum-of-first-n-proof}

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

### Adlandırılmış taktikler {#named-tactics}

`calc` adımlarındaki yaygın `by` gerekçeleri:

| Taktik | Kullanım |
|---|---|
| `by auto` | tam otomatik doğrulama basamaklarını çalıştır (önemsiz, yapısal ve biçimsel sonuçlandırma) |
| `by omega` | doğrusal tam sayı aritmetiği |
| `by ring` | halka aksiyomu yeniden yazımı |
| `by field` | cisim aksiyomu yeniden yazımı |
| `by simp [rules]` | isteğe bağlı yardımcı teorem listesiyle sadeleştirme yeniden yazımı |
| `by arithmetic` | otomatik kanıtlayıcı aracılığıyla tam sayı aritmetiği sonuçlandırması |
| `by unfold NAME` | `NAME` tanımını aç (veya argümansız yalın `by definition` / `by def`) |
| `by distributivity`, `by commutativity`, `by associativity` | cebirsel yasalar |
| `by precondition`, `by assumption` | kapsam içindeki önkoşullardan veya hipotezlerden bir adımı kapat |
| `by IH` | tümevarım hipotezi (`induction` içinde; takma ad: `by induction_hypothesis`) |
| `by <lemma_name>` | daha önce kanıtlanmış bir yardımcı teoreme başvur (`by apply <lemma_name>` kısaltması) |

### Neden `calc`? {#why-calc}

Tek bir `by auto` ile karşılaştırıldığında:

- **Okunabilir**: her adım *nedenini* belgeler — kod incelemesinde yararlıdır.
- **Sağlam**: bir adım başarısız olursa, tam olarak hangi adımın başarısız olduğunu bilirsiniz.
- **Bileşimsel**: adlandırılmış yardımcı teoremler yeniden kullanılabilir yapı taşları haline gelir.
- **Hızlı**: biçimsel doğrulama motoru her adımı ayrı ayrı sonuçlandırır;
  küçük yerel adımlar tek bir monolitik hedeften daha hızlı doğrulanır.

### `calc` yeterli olmadığında {#when-calc-isn-t-enough}

- Kanıt durumlara ayırma gerektiriyor → `proof by cases x { case ... => ... }` kullanın.
- Tümevarım gerektiriyor → `proof by induction x { case ... => calc { ... } }` içine sarın.
- Ara olgular gerektiriyor → `calc` bloğundan önce `have h: P by ...;` ile tanıtın.
- Yol eşitliği (path equality) veya yüksek mertebeden akıl yürütme gerektiriyor →
  `by cubical`, yapılandırılmış kanıt adımları veya açık kanıt terimlerini (`proof = ...`) birleştirin.

### Ayrıca bakınız {#see-also}

- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — tam taktik
  DSL'i.
- **[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)**
  — pratikte döngü değişmezleri ve biçimsel doğrulama.

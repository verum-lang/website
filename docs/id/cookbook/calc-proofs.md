---
title: "Menulis pembuktian kecil dengan calc"
description: Pembuktian ekuasional yang terbaca seperti aljabar — langkah demi langkah.
locale: "id"
canonicalId: "cookbook/calc-proofs"
canonicalSha256: "d1c1c88f7c11a8f8"
slug: "/id/docs/cookbook/calc-proofs"
---

# Pembuktian `calc` {#calc-proofs}

Blok `calc` membuktikan suatu kesamaan atau relasi urutan dengan menampilkan rangkaian
langkah, yang masing-masing dibenarkan oleh taktik atau lema. Bentuknya terbaca seperti soal aljabar.

## Mulai cepat {#quick-start}

Buktikan ekspansi binomial langkah demi langkah dalam blok teorema `calc` dan periksa
identitasnya pada bilangan bulat konkret di `fn main()`:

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

### Rangkaian paling sederhana {#the-simplest-chain}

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

Setiap `==` adalah sebuah langkah. Blok `{ by ... }` membenarkan penulisan ulang tersebut (Anda juga dapat
menulis bentuk postfix `== target by justification`).

### Relasi campuran {#mixed-relations}

```verum
theorem bounded(x: Int { 0 <= self && self <= 10 }): x + 1 <= 11 {
    calc {
        x + 1
      <= { by omega }      10 + 1
      == { by arithmetic } 11
    }
}
```

Sebuah rangkaian dapat mencampur `==`, `<=`, `<`, `>=`, `>` (monoton dalam satu arah). Relasi
akhir yang ditetapkan oleh rangkaian adalah relasi **paling longgar** yang digunakan.

### Dengan lema bernama {#with-a-named-lemma}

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

`by IH` (atau `by induction_hypothesis`) merujuk pada hipotesis induktif
di dalam pembuktian `induction`.

### Pembuktian jumlah n bilangan pertama {#sum-of-first-n-proof}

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

### Taktik bernama {#named-tactics}

Pembenaran `by` yang umum dalam langkah `calc`:

| Taktik | Kegunaan |
|---|---|
| `by auto` | jalankan tangga verifikasi otomatis lengkap (pelepasan trivial, struktural, dan formal) |
| `by omega` | aritmetika bilangan bulat linear |
| `by ring` | penulisan ulang aksioma gelanggang (ring) |
| `by field` | penulisan ulang aksioma lapangan (field) |
| `by simp [rules]` | penulisan ulang penyederhanaan dengan daftar lema opsional |
| `by arithmetic` | pelepasan aritmetika bilangan bulat melalui pembukti otomatis |
| `by unfold NAME` | buka definisi `NAME` (atau `by definition` / `by def` saja tanpa argumen) |
| `by distributivity`, `by commutativity`, `by associativity` | hukum aljabar |
| `by precondition`, `by assumption` | tutup langkah dari prakondisi atau hipotesis dalam cakupan |
| `by IH` | hipotesis induktif (di dalam `induction`; alias: `by induction_hypothesis`) |
| `by <lemma_name>` | rujuk lema yang telah dibuktikan sebelumnya (singkatan untuk `by apply <lemma_name>`) |

### Mengapa `calc`? {#why-calc}

Dibandingkan dengan satu `by auto` saja:

- **Mudah dibaca**: setiap langkah mendokumentasikan *mengapa* — berguna dalam peninjauan kode.
- **Tangguh**: jika satu langkah gagal, Anda tahu persis langkah mana yang gagal.
- **Komposisional**: lema bernama menjadi blok penyusun yang dapat digunakan kembali.
- **Cepat**: mesin verifikasi formal melepaskan setiap langkah secara terpisah;
  langkah lokal yang kecil terverifikasi lebih cepat daripada satu tujuan monolitik.

### Ketika `calc` tidak cukup {#when-calc-isn-t-enough}

- Pembuktian memerlukan pemecahan kasus → gunakan `proof by cases x { case ... => ... }`.
- Memerlukan induksi → bungkus dalam `proof by induction x { case ... => calc { ... } }`.
- Memerlukan fakta perantara → perkenalkan dengan `have h: P by ...;` sebelum
  blok `calc`.
- Memerlukan kesamaan jalur (path equality) atau penalaran tingkat tinggi → kombinasikan `by cubical`,
  langkah pembuktian terstruktur, atau suku pembuktian eksplisit (`proof = ...`).

### Lihat juga {#see-also}

- **[Verifikasi → pembuktian](/id/docs/verification/proofs)** — DSL taktik
  lengkap.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — invarian perulangan dan verifikasi formal dalam praktik.

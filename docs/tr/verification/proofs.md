---
sidebar_position: 5
title: "Kanıtlar"
description: "Verum dokümantasyonu: Kanıtlar."
locale: "tr"
canonicalId: "verification/proofs"
canonicalSha256: "128bea48336a40f6"
slug: "/tr/docs/verification/proofs"
---

# Kanıtlar {#proofs}

SMT bir yükümlülüğü çözemediğinde — kuram karar verilemez olduğunda,
niceleyici yapısı zor olduğunda ya da değişmez tümevarım gerektirdiğinde —
bir **kanıt terimi (proof term)** yazarsınız.

Verum’un kanıt DSL’i Coq’un taktiklerinden ve Lean’in terim kipindeki
kanıtlarından esinlenmiştir, ancak doğrudan dilin içine tümleştirilmiştir.

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir bir `fn main()` ile aynı dosyada `proof by auto` kullanarak
bir `theorem` bildirin ve kanıtlayın:

```verum
theorem zero_left(n: Int): 0 + n == n {
    proof by auto
}

fn main() {
    let n = 42;
    assert_eq(0 + n, n);
    print(f"proofs ok: {0 + n}");
}
```

## Teorem, lemma, aksiyom {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — sonraki doğrulamalarda kullanılan adlandırılmış bir kanıt.
- **`lemma`** — yerel bir yardımcı (`theorem` ile aynı, görünürlüğü daha düşüktür).
- **`axiom`** — denetlenmemiş bir sav. İdareli kullanılır.
- **`corollary`** — "X’ten çıkar" anlamında sözdizimsel şeker.

## Taktik seçimi {#choosing-a-tactic}

| Hedef biçimi | Önerilen taktik | Örnek kullanım |
|---|---|---|
| Doğrusal tam sayı aritmetiği / eşitsizlikler | `omega` | `a <= b => 2 * a <= 2 * b`, dizi sınırları |
| Halka / polinom eşitlikleri | `ring` | `a * (b + c) == a * b + a * c` |
| Cebirsel ve tanımsal sadeleştirme | `simp` / `unfold` | Saf yardımcı tanımları açma |
| Listeler, ağaçlar, doğal sayılar üzerinde yapısal özyineleme | `induction x { ... }` | `reverse_reverse`, uzunluk korunumu |
| Adım adım eşitliksel akıl yürütme | `calc { a == { by ... } b }` | Okunabilir çok adımlı cebirsel türetmeler |
| Genel birinci derece / karma kuramlar | `auto` / `smt` | Eşitsizlikleri, dizileri ve lemmaları birleştirme |
| Olanaksız bir dalı çürütme | `contradiction` | Ulaşılamaz `match` kollarını kapatma |

## Taktikler {#tactics}

Dilbilgisinin `tactic_name` üretimi şu adları listeler:

### Karar yordamları {#decision-procedures}

| Taktik | Rol |
|--------|-----|
| `auto`    | SMT + yaygın karar yordamlarını dener |
| `smt`     | doğrudan yetkinlik yönlendiricisine dağıtır |
| `simp`    | sadeleştirme yeniden yazımı |
| `ring`    | halka aksiyomu yeniden yazımı (aritmetik için) |
| `field`   | cisim aksiyomu yeniden yazımı |
| `omega`   | doğrusal tam sayı / rasyonel aritmetik |
| `blast`   | agresif eşleşik kapanış + yeniden yazım |
| `trivial` | yansımalılık / doğrudanlık ile çözer |

### Kanıt yapısı {#proof-structure}

| Taktik | Rol |
|--------|-----|
| `assumption`    | kapsam içindeki bir hipotezden hedefi kapatır |
| `contradiction` | hipotez kümesinden yanlışlık (false) türetir |
| `induction x`   | `x` üzerinde yapısal tümevarım |
| `cases x`       | `x` üzerinde durum ayrımı |
| `rewrite lemma` / `rewrite < lemma` | bir lemma kullanarak yeniden yazar (isteğe bağlı `<` yönü tersine çevirir; isteğe bağlı `at h` bir hipotezi hedefler; `rw` kısaltmadır) |
| `unfold name`   | bir tanımı açar |
| `apply lemma`   | adlandırılmış bir lemmayı uygular |
| `exact term`    | verilen terimle kapatır |
| `intro` / `intros` | hipotezleri içeri alır |

### Kübik / HoTT’a özgü {#cubical-hott-specific}

| Taktik | Rol |
|--------|-----|
| `cubical`         | kübik normalleştiriciye yönlendirir |
| `category_simp`   | kategori kuramsal yeniden yazımlar |
| `category_law`    | hedef üzerinde kategori yasalarını otomatik olarak uygular (`category_law<C>()`, yasa adı argümanı yoktur) |
| `descent_check`   | iniş (descent) tarzı bir özelliği doğrular |

### Birleştiriciler {#combinators}

```
try { T } [else { T' }]      // T'yi dener, başarısızlıkta T'ye düşer
repeat { T }                 // T'yi sabit noktaya dek uygular (sınırlı repeat(n) EBNF'te ayrılmıştır)
first { T1; T2; ... }        // seçenekleri sırayla dener, ilk başarıda durur
all_goals { T }              // T'yi kalan her hedefe uygular
focus { T }                  // T'yi odaklanılan hedefe uygular (focus(n) EBNF'te ayrılmıştır)
```

### Yapılandırılmış kanıt anahtar sözcükleri {#structured-proof-keywords}

```
have   h : T by ...          // kanıtıyla birlikte yerel bir varsayım ekler
show   goal                  // neyi kanıtladığımızı belirtir
suffices T by ...            // T'yi göstermeye indirger
obtain (a, b) from ex        // varlıksal bir ifadeyi yapıbozuma uğratır
qed                          // geçerli hedefi kapatır (sonlandırıcı)
```

Kullanıcı taktikleri bu kümeyi `tactic` bildirim anahtar sözcüğü
aracılığıyla genişletir (bkz. aşağıdaki **Taktik genişletilebilirliği**).

## `calc` — eşitliksel akıl yürütme {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Makine denetimi {#machine-checking}

İster elle yazılmış, ister bir taktik tarafından üretilmiş, isterse bir SMT
sertifikasından oluşturulmuş olsun, her kanıt terimi LCF tarzı güvenilir
denetleyici olan **`verum_kernel`**’e ulaşır. Çekirdek, her `CoreTerm`
yapıcısı için bir türleme kuralı kullanarak kanıt terimini bildirilen türüne
karşı yeniden denetler — Var / Universe / Pi / Lam / App / Sigma / Pair /
Fst / Snd / PathTy / Refl / PathOver / HComp / Transport / Glue /
Refine / Quotient / QuotIntro / QuotElim / Inductive / Elim /
Axiom ile birlikte Diakrisis ε/α + kipsel + uyumlu (∫ ⊣ ♭ ⊣ ♯)
işleçleri. Tam kural taksonomisi 38 adlandırılmış çekirdek kuralını
(`proof_tree.rs::full_list()` içindeki `KernelRule`) sıralar; tam liste ve
kesin uygulama sınırları için [güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)
sayfasına bakın (adlandırılmış `HComp` ve `Glue` şu anda `UnsupportedCubical`
döndürür ve `replay_smt_cert`, `Err(KernelError.UnsupportedSmtCertificate)`
döndürmeden önce sertifika zarfını ve yükümlülük özetini doğrular — SMT
sertifikalarına çekirdekte güvenilmez veya bunlar yeniden oynatılmaz).
Taşınabilir kapalı kanıt
yeniden oynatma (`verum-native/1` ve isteğe bağlı `verum-native-funext/1`),
`verum_proof`’un ikili yerine koyma + NbE denetleyicileri üzerinden çalışır
ve kesin üst düzey teoremler (`law(j)` ile örneklenen meta-yalnız rank-2
bağımlı yasa hipotezleri `fn<i: meta X>() -> E(...)` dahil)
`verum_source_proof` üzerinden detaylandırılır.

Taktiklerin Verum’un güvenilir hesaplama tabanının (TCB) *dışında* olmasının
nedeni budur — hatalı bir taktik ya bir kanıt terimi oluşturmakta başarısız
olur ya da çekirdeğin reddettiği hatalı türlenmiş bir terim üretir; geçitten
yanlış bir teoremi gizlice geçiremez.

`@verify(certified)` ek olarak dikey bir doğrulama tekniği üzerinden çapraz
doğrulama (`verum_smt::portfolio_executor` içinde `solve_cross_validate`
aracılığıyla) ve çekirdek oluşum denetimleri çalıştırır. Kapalı yerel
kanıt sertifikaları `verum check-proof` ile yeniden denetlenen `.vproof` /
`verum-native/1` biçimini kullanır. `verum export` komutunun `typed-ir`
ve `owl2-fs` hedeflerini desteklediğini ve herhangi bir dosya yazmadan
önce dış kanıt yardımcısı biçimlerini (Lean, Coq, Agda, Dedukti,
Metamath) `106` çıkış koduyla reddettiğini unutmayın — bkz.
[Kanıt dışa aktarımı](./proof-export.md). Tam kural kümesi için
**[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
sayfasına ve varsayılan sonuçların bir derlem boyunca nasıl
denetlendiğini öğrenmek için
**[Çerçeve aksiyomları](/tr/docs/verification/framework-axioms)**
sayfasına bakın.

## Kanıt taşıyan bayt kodu {#proof-carrying-bytecode}

Verum’un VBC biçimi isteğe bağlı olarak kanıt sertifikalarını bayt kodunun
yanına gömer (`verum_smt::proof_carrying_code` aracılığıyla). Modülün bir
tüketicisi şunları yapabilir:

- kanıtları bağımsız olarak doğrulamak (derleyiciyi yeniden çalıştırmadan);
- sertifikaya güvenmek ve doğrulamayı atlamak;
- sertifika geçersizse modülü reddetmek.

Bu, tüketicilerin kanıtları çevrimdışı denetleyebileceği doğrulanmış
kütüphanelerin dağıtımını mümkün kılar.

## Aşağıdan yukarıya kanıt oluşturma {#building-a-proof-bottom-up}

1. `by auto` ile başlayın ve SMT’nin ne kadar ilerlediğini görün.
2. Başarısız olursa karşı örneği inceleyin.
3. Sorunu parçalayan lemmalar (`have h: T by ...`) ekleyin.
4. Gereken yerlerde tümevarım uygulayın.
5. `qed` noktasına ulaşın.

Deneyimli kullanıcıların tipik iş akışı: yükümlülüklerin %60’ı `by auto`,
%30’u `by induction X; auto`, %10’u ise gerçek çalışma gerektirir.

## Yaygın kalıplar {#common-patterns}

### Listeler üzerinde yapısal tümevarım {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Toplam türleri üzerinde durum analizi {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case Maybe.None    => qed
        case Maybe.Some(n) => qed
    }
}
```

### Çelişki {#contradiction}

```verum
lemma no_negative_length<T>(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... len() tanımından saçmalık türet
        qed
    }
}
```

## Taktik genişletilebilirliği {#tactic-extensibility}

Kullanıcılar `tactic` bildirim anahtar sözcüğüyle (`grammar/verum.ebnf`
içindeki `tactic_decl`) yeniden kullanılabilir özel taktikler
tanımlayabilir. Özel adlandırılmış taktiklerin `proof by custom_tactic()`
üzerinden doğrudan kanıt arama dağıtımının `verum verify` içine henüz
bağlanmadığını unutmayın (bkz. [Taktik DSL](./tactic-dsl.md)):

```verum
tactic ring_then_smt() {
    first {
        ring;
        simp;
        smt
    }
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_then_smt()
}
```

Parametreli taktikler, birleştirici cebiri, meta programlama ilkelleri
ve standart taktik kütüphanesi (`core.proof.tactics`) için
**[Taktik DSL](./tactic-dsl.md)** sayfasına bakın.

## Ayrıca bakınız {#see-also}

- **[Aşamalı doğrulama](/tr/docs/verification/gradual-verification)**
  — kanıtlara ne zaman başvurulacağı; iki katmanlı strateji dağıtımı.
- **[Kübik ve HoTT](/tr/docs/verification/cubical-hott)** — yol türleri
  için kanıt teknikleri.
- **[Çerçeve aksiyomları](/tr/docs/verification/framework-axioms)** —
  kanıt gövdeleri içinde `apply` tarafından tüketilen, açık atıflarla
  varsayılan dış sonuçlar (Lurie HTT, Connes, Petz, …).
- **[Mimari → SMT tümleşimi](/tr/docs/architecture/smt-integration)**
  — taktiklerin çözücüyü nasıl çağırdığı.
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)**
  — taktiklerin yaydığı her kanıt terimini yeniden doğrulayan LCF denetim
  döngüsü; çekirdeğin denetimi tek geçit olduğu için 22 dilbilgisi taktiğinin
  her biri TCB’nin dışındadır.

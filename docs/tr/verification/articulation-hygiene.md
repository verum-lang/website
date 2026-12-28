---
sidebar_position: 18
title: "Artikülasyon Hijyeni"
description: "Verum belgeleri: Artikülasyon Hijyeni."
locale: "tr"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/tr/docs/verification/articulation-hygiene"
---

# Artikülasyon Hijyeni {#articulation-hygiene}

> Verum'daki her "self-X" yüzeyi `(Φ, Φ^κ, t)` biçiminde çarpanlarına
> ayrılır; burada Φ açık bir iç-funktör (endofunctor), Φ^κ bunun
> κ-yinelemesi ve t bir son veya sabit nesnedir. Derinlik tanığı,
> her paradoks için ayrı hilelere gerek duymadan derleme zamanında
> Yanofsky paradoks şemasını engeller.

Artikülasyon Hijyeni, çekirdeğin [`K-Refine`](trusted-kernel.md)
derinlik denetiminin yüzey sözdizimi karşılığıdır. `K-Refine` katı
M-yineleme derinlik katmanlaşmasını CoreTerm düzeyinde zorunlu
kılarken, Artikülasyon Hijyeni aynı disiplini Verum'un yüzey
sözdizimine taşır: her özyinelemeli türün, eş-özyinelemeli gözlemin,
HIT yol-hücresinin, özyinelemeli işlevin veya `self` taşıyan protokol
gövdesinin bir `(Φ, κ, t)` çarpanlara ayırmasını kabul etmesi
gerekir; burada Φ açık bir iç-funktör ve κ bir derinlik tanığıdır.

Bu sayfa [VVA](../architecture/verification-pipeline.md) §13 için
normatiftir.

---

## Hızlı başlangıç {#quick-start}

Bağımsız katmanları ham tamsayılara indirgemek yerine kavramsal sınırları korumak için ayrı adlandırılmış sarmalayıcı türler kullanın:

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. İlke (NO-19) {#1-principle-no-19}

Hijyen ilkesi tek bir yeniden yazma yasasıdır:

> **NO-19.** Kendisini dönüşlü olarak adlandıran her Verum yüzey biçimi
> (`Self`, `This`, `Same`, `Own`, bir yapıcı argümanında türün kendi
> adı, `@recursive` / `@corecursive` işaretçileri, HIT'lerin
> yol-hücresi varyantları, meta içindeki alıntı sözdizimi) bir
> `(Φ, Φ^κ, t)` üçlüsüne indirgenebilir olmalıdır; burada:
>
> - **Φ**, taşıyıcı kategori üzerinde *açık* bir iç-funktördür;
> - **Φ^κ**, κ belirli bir sıral sayı (1, ω, ω^op, …) olmak üzere
>   bunun κ-yinelemesidir;
> - **t**, yineleme ile ulaşılan *adlandırılmış* bir son veya sabit
>   nesnedir.

Bu üçlü bir *derinlik tanığıdır*: `(Φ, κ, t)` üçlüsünün varlığı,
öz-gönderimin belirli sayıda M-yineleme adımından geçtiği anlamına
gelir ve çekirdek, `dp(self) ≥ dp(carrier) + 1` koşulunu zorlayacak
herhangi bir dönüşlü kullanımı reddedebilir. Bu, tam olarak
[Yanofsky 2003](https://arxiv.org/abs/math/0305282) çalışmasının
evrensel paradoks şeması için gerekli olduğunu gösterdiği eşitsizliktir;
bunu yüzeyde engellemek Russell, Curry, Cantor, Burali-Forti, Tarski,
Lawvere, Girard, Gödel tarzı köşegenler, Löb ve Grelling–Nelson
paradokslarının hepsini tek seferde kapatır.

Verum burada iki uç nokta arasında konumlanır:

- **Coq / Lean / Agda**: tümevarımlı yapıcılar üzerinde katı bir
  pozitiflik denetimiyle impredikatifliği yasaklar, ardından kalan
  sorunları vaka bazında yamalar (Coq'un `Set` impredikatif-Prop
  anahtarı, Lean'in bölüm-aksiyomu sağlamlık kanıtı, Agda'nın
  `--without-K` bayrağı). Her sistem *farklı* bir paradoks engelleyici
  kümesini içselleştirir.
- **Haskell / OCaml**: paradoksları hiç engellemez (`forall a. a`
  doluysa System F Russell türlemesini kabul eder; sağlamlık çalışma
  zamanından gelir).

Verum'un yaklaşımı: tek bir kural (`K-Refine` + onun yüzey yükseltmesi
olarak Artikülasyon Hijyeni) her paradoks şemasını aynı anda kapatır ve
uygulama maliyeti §13.2 çarpanlara ayırma tablosunun boyutuyla — sekiz
satırla — sınırlıdır.

---

## 2. Hijyen tablosu (§13.2) {#2-the-hygiene-table-13-2}

| Yüzey biçimi | Çarpanlara ayırma `(Φ, κ, t)` |
|---|---|
| `Self` (protokol gövdesinde) | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| Değiştirilebilir `&mut self` | `(Id_via_write, 1, current)` |
| `type T is Base \| Rec(T)` içinde tümevarımlı `Rec(...)` | `(T_succ, ω, least_fp)` |
| Eş-tümevarımlı `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| `Loop() = Base..Base` ile HIT `S1` | `(loop_action, ω, base)` |
| Alıntı `quote { expr }` (meta) | `(Meta_lift, 1, expr_ast)` |

**Üçlülerin okunması.** Her üçlü şöyle okunur: yüzey biçimi, Φ'nin
t'ye uygulanmış κ-ıncı yinelemesini gösterir.

- `(Id, 1, receiver_object)` — aşikâr çarpanlara ayırma: bir protokol
  gövdesindeki `self`, birim funktörün bir uygulamasından sonra alıcıdır.
- `(T_succ, ω, least_fp)` — tümevarımlı tür, `Base` üzerinden ω
  yineleme sonrasında ulaşılan `T_succ(X) = Base + Rec(X)` *ardıl
  funktörünün* en küçük sabit noktasıdır.
- `(T_prod_A, ω^op, greatest_fp)` — eş-tümevarımlı tür,
  `T_prod_A(X) = A × X` funktörünün *en büyük* sabit noktasıdır
  (ω^op = ters limit inşası).
- `(loop_action, ω, base)` — bir HIT yol-hücresi varyantı
  `Loop() = Base..Base`, ω yinelemeden sonra `Loop : base = base`
  döngüsünün etkisini gösterir.
- `(Meta_lift, 1, expr_ast)` — meta sisteminde bir ifadeyi alıntılamak,
  sözdiziminden AST'ye yükseltme funktörü olan `Meta_lift`
  funktörünün bir uygulamasıdır.

Çarpanlara ayırmalar iki yerde önem taşır: **belgeleme olarak**
okuyucunun her yapının kategorik yapısını anlamasını sağlar; **derleyici
disiplini olarak** çekirdeğe `K-Refine`'ın `dp` hesabına koyabileceği
kesin bir κ verir.

---

## 3. Derleyici yaptırımı {#3-compiler-enforcement}

Hijyen iki katman halinde aşamalandırılmıştır — bir derlemin profilini
ortaya çıkaran bir *raporlayıcı* ve çarpanlarına ayrılamayan
öz-gönderimleri derleme zamanı hatalarına dönüştüren bağlayıcı bir
*çekirdek geçişi*.

### 3.1 Denetim raporlayıcısı {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # CI dostu
```

Raporlayıcı geçerli proje bildirim dizini altındaki her `.vr` dosyasını
dolaşır (konumsal yol argümanı kabul edilmez), tür ve işlev bildirimlerini
inceler ve her öz-gönderimli yüzey biçimini §13.2 tablosuna göre sınıflandırır.
Bağlayıcı değildir — amacı yazarların inceleyebilmesi için derlemin hijyen
profilini ortaya çıkarmaktır.

Tanınan yüzeyler:

| Algılanan yüzey | Hijyen sınıfı | Çarpanlara ayırma |
|---|---|---|
| `type T is Base \| Rec(T)` (Path öz-gönderimi) | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)` (Generic öz-gönderimi) | `inductive` | yukarıdaki gibi |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base` (yol-hücresi varyantı) | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)` (newtype gövdesi) | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

Özyineleme gezgini bilinçli olarak tutucudur: iç içe geçmiş herhangi
bir tür konumundaki özyinelemenin algılanması için `TypeKind::{Path,
Generic, Tuple, Array, Slice, Function, Reference, DependentApp,
PathType}` üzerinden aşağı iner, ancak tür takma adlarını izlemez. Bu
yöndeki tutuculuk (yanlış negatifler) kabul edilebilir; tersi yön (aşırı
işaretleme) geçerli kodu engellerdi.

**Örnek çıktı:**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

JSON çıktısı, deterministik CI tüketimi için `schema_version: 1` ile
aynı veriyi yansıtır.

### 3.2 Katı hijyen kapısı {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

Katı kapı, hijyen denetimini tavsiye niteliğinde raporlamadan bağlayıcı bir
CI başarısızlığına yükseltir. Proje bildirim dizini altındaki her `.vr`
dosyasını dolaşır ve işlev gövdelerini inceler:

1. `self` alıcı parametresine sahip yöntemlere (`self` ile `Self.Item`
   veya `&mut self` gibi ilişkili izdüşümlerin kapsayan bildirim tarafından
   meşru biçimde bağlandığı yerlerde) izin verilir.
2. Serbest işlevler, ham ve çarpanlarına ayrılmamış `self` geçişleri için
   ifade ağaçları boyunca özyinelemeli olarak denetlenir.
3. Serbest bir işlev gövdesindeki herhangi bir ham `self`,
   `E_HYGIENE_UNFACTORED_SELF` koduyla bildirilir ve
   `verum audit --hygiene-strict` komutunun sıfırdan farklı çıkış vermesine
   yol açar.

CI içinde katı hijyen etkinleştirildiğinde, çarpanlarına ayrılmamış `self`
başvuruları derlemeyi mekanik olarak başarısız kılar; `--hygiene` ise
tümevarımlı, eş-tümevarımlı, HIT, newtype, özyinelemeli ve eş-özyinelemeli
yüzeyler boyunca eşlik eden tavsiye niteliğindeki profili sağlar.

---

## 4. Çözümlü örnekler {#4-worked-examples}

### 4.1 `Nat` — kanonik tümevarımlı tür {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

Raporlayıcı sınıflandırması: `inductive`, çarpanlara ayırma
`(T_succ, ω, least_fp)`. `T_succ(X) = 1 + X` ardıl funktörünün en küçük
sabit noktası `Zero` üzerinden ω yinelemededir — ℕ'in maybe-monadının
başlangıç cebiri olarak iyi bilinen inşası.

`K-Refine` terimleriyle: `dp(Nat) = 1` (yapıcılarının evreninin bir
M-yineleme adımı ötesi), dolayısıyla `Nat` üzerindeki herhangi bir
yüklem `dp(P) < 2` koşulunu sağlamalıdır — yani `P`, ≤ 1 evreninde
yaşar. `Nat.eq` gibi bir yüklem 0 evreninde yaşar ve eşitsizliği sağlar;
`λ n. ¬(P_n n)` (Russell tarzı) köşegen yüklemi `dp(P)`'yi eşiğin
ötesine iter ve reddedilir.

### 4.2 `Stream<A>` — kanonik eş-tümevarımlı tür {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

Raporlayıcı sınıflandırması: `coinductive`, çarpanlara ayırma
`(T_prod, ω^op, greatest_fp)`. `T_prod_A(X) = A × X` funktörünün en
büyük sabit noktası ters limittir — tümevarımlı durumun kategorik
ikili. Üretkenlik (her gözlem adımının sonlanması) `K-Refine`'ın
eş-özyineleme tarafıdır.

### 4.3 `S1` — bir çember (HIT) {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

Raporlayıcı sınıflandırması: `higher-inductive`, çarpanlara ayırma
`(path_action, ω, base)`. `Loop() = Base..Base` yol-hücresi varyantı,
taşıyıcıdaki bir döngünün etkisini gösterir — bir HIT'i sıradan bir
tümevarımlı türden ayıran homotopi kuramsal içerik. κ = ω çarpanlara
ayırması, döngü etkisinin keyfi sayıda yinelemesinin kabul edilebilir
olduğunu gösterir (homotopide `Loop ∘ Loop ∘ Loop = Loop`).

### 4.4 `@recursive` ve `@corecursive` işlevler {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive`, `(unfold_f, ω, fix_f)` olarak çarpanlarına ayrılır —
işlevin sabit noktasına kadar açık biçimde açılması. `@corecursive`
ikil olarak `(corec_g, ω^op, fix_g)` biçiminde çarpanlarına ayrılır.
Öznitelik, raporlayıcının sınıflandırdığı yüzey işaretçisidir; çekirdek
geçişi ayrıca gövde içindeki sonlanma / üretkenliği denetler.

---

## 5. Diğer sistemlerle ilişkisi {#5-relation-to-other-systems}

| Sistem | Yanofsky paradoks şemasını nasıl engeller |
|---|---|
| Coq | `Inductive` üzerinde katı pozitiflik denetimi; impredikatif-`Prop` anahtarı; aksiyom başına sağlamlık incelemesi (iyi temellendirilmiş özyineleme için `Acc`). |
| Lean 4 | Katı pozitiflik; çekirdeğe gömülü bölüm-aksiyomu sağlamlığı; impredikatif `Type` yok. |
| Agda | `--without-K` bayrağı; pozitiflik denetleyicisi; impredikatiflik yok; isteğe bağlı boyutlandırılmış türler. |
| Idris 2 | Nicel Tür Kuramı; bütünsellik denetleyicisi üretken olmayan eş-özyinelemeyi reddeder. |
| F* | SMT kapatmalı iyileştirme alt türleri; yerleşik HIT desteği yok. |
| Verum (bu sistem) | Tek çekirdek kuralı `K-Refine` (`dp(P) < dp(A) + 1`) + bunun yüzey yükseltmesi olarak Artikülasyon Hijyeni. §13.2 tablosu öz-gönderimli yüzey biçimlerinin *eksiksiz* dökümüdür; her biçim çekirdeğin derinlik denetimine koyabileceği bir üçlüyle eşlenir. |

Verum'un yaptığı ödünleşim *genişlik yerine tekdüzeliktir*: tek bir
kural tüm paradoks şekillerini kapsar; bunun bedeli her öz-gönderimli
yapının bir §13.2 girdisine sahip olmasını gerektirmesidir. Yeni
öz-gönderimli yapılar yüzey sözdiziminde yasal hale gelmeden önce
hijyen tablosuna bir uzantı gerektirir.

---

## 6. Kod tabanında nereye bakılmalı {#6-where-to-look-in-the-codebase}

| Yüzey | Kaynak |
|---------|--------|
| Raporlayıcı — `verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_with_format`) |
| Katı kapı — `verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs` (`audit_hygiene_strict_with_format`), `crates/verum_cli/src/commands/audit_gate.rs` üzerinden kapılanır |
| `E_HYGIENE_UNFACTORED_SELF` tanılaması | `crates/verum_cli/src/commands/audit.rs` |
| Yüzey biçimi gerileme paketi | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| Çekirdek tarafı ilkelleri | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. Uygulama yüzeyi — çekirdek tarafı ilkelleri {#7-implementation-surface-the-kernel-side-primitives}

Artikülasyon hijyeni disiplini üç çekirdek modülünde yer alır
([kernel-module-map](./kernel-module-map.md) içinde kataloglanmıştır):

| Modül | Rol |
|--------|------|
| `verum_kernel::factorisation` | `FactorisationSystem` + `Factorisation` veri türleri, `is_orthogonal` karar verilebilir yüklemi, `factorise` algoritmik oluşturucusu, `build_epi_mono_factorisation` (HTT 5.2.8.4), `build_n_truncation_factorisation` (HTT 5.2.8.16), `build_localisation_factorisation` (HTT 5.2.7.5), `factorisation_uniqueness`, `closure_under_composition` |
| `verum_kernel::depth` | Sonlu M-yineleme derinliği için `m_depth(term)` (Diakrisis T-2f*); sıral-sayı değerli kip derinliği için `m_depth_omega(term) -> OrdinalDepth` (Teorem 136.T sonluötesi katmanlaşma); iyileştirme türü oluşumunu `md^ω(P) < md^ω(A) + 1` koşuluna bağlayan `check_refine_omega` çekirdek kuralı giriş noktası |
| `verum_kernel::truncation` | `(loop_action, ω, base)` HIT yol-hücresi çarpanlara ayırmasında kullanılan n-kesme `τ_{≤n}` (Lurie HTT 5.5.6) |

§1'deki `(Φ, κ, t)` üçlüsü doğrudan şuna karşılık gelir:
- `Φ` ↔ bir `FactorisationSystem.left_class_name` / `Factorisation.left_factor` sınıf üreteci,
- `κ` ↔ bir `OrdinalDepth` Cantor normal biçim değeri,
- `t` ↔ bir `truncation::Truncation` kaydı (`level: Ordinal` alanını taşır).

CLI'ın `verum audit --hygiene` ve `--hygiene-strict` geçişleri, proje
bildirimleri üzerinde çalışan ve çarpanlara ayrılmamış ham `self`
başvurularını `E_HYGIENE_UNFACTORED_SELF` ile reddeden AST gezginleridir
(çekirdek içi `verum_kernel::{factorisation, depth, truncation}`
ilkellerinden ayrıdır).

## 8. İleri okuma {#8-further-reading}

- [Çekirdek modül haritası](./kernel-module-map.md) — bu disiplinin
  kullandığı çekirdek modüllerinin tam envanteri.
- [Güvenilir çekirdek](./trusted-kernel.md) — `K-Refine` kuralı ve
  metakuramı.
- [Cubical / HoTT giriş](./cubical-hott.md) — `(loop_action, ω, base)`
  çarpanlara ayırmasının kaynağı olan HIT yol-hücreleri.
- [Çerçeve aksiyomları](./framework-axioms.md) — aksiyom bağlı
  yüzeylerin hijyen denetimiyle nasıl etkileşime girdiği.
- [Yansıma kulesi](./reflection-tower.md) — hijyen disiplininin
  altında yaşadığı MSFS temelli meta-sağlamlık katmanı.
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential
  Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic
  Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>

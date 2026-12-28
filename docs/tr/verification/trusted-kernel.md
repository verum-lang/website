---
sidebar_position: 4
title: "Güvenilir Çekirdek"
description: "Verum belgeleri: Güvenilir Çekirdek."
locale: "tr"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/tr/docs/verification/trusted-kernel"
---

# Güvenilir Çekirdek {#the-trusted-kernel}

Verum, aynı kasa içinde küçük bir kanıt terimi denetleyicisi ile daha geniş
bir doğrulama altyapısına sahiptir. Bu sayfa, en küçük sertifika kalkülüsünü
ve onun etrafındaki denetim mekanizmalarını açıklar. Kabul edilen bir
sertifika, uygulamasına ve yürütme ortamına bağlı olarak, o giriş noktası
tarafından denetlenen biçimsel yargıyı tesis eder.

| Yüzey | Rol |
|---|---|
| `proof_checker` | Kapalı bağımlı tür ve olağan tümevarım sertifikalarının doğrudan denetimi |
| `proof_checker_nbe` | Aynı parça için alternatif dönüştürme ve denetleme algoritması |
| `kernel_v0` ve `KernelRuleId` | Önyükleme açıklamaları, kural bildirimleri ve beyan edilen meta-kuram gereksinimleri |

[Mimari sınırı](../architecture/trusted-kernel.md), bunları daha geniş
`CoreTerm` kalkülüsünden ve SMT doğrulama beyanlarından ayırır.
[Bilgi sistemi profili](./knowledge-systems.md), Noesis içinde
tekrarlanabilir kabul ve kullanımı açıklar.

---

## Hızlı başlangıç {#quick-start}

Sınırlı bir orta nokta yardımcı savını (lemma) ve buna karşılık gelen çalıştırılabilir işlevi kanıt yükümlülüğü ardışık düzeninden geçirin:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Neden LCF ve neden bu kadar küçük {#1-why-lcf-and-why-so-small}

Kanıt terimi yolu, LCF tarzı sistemler ve modern kanıt asistanları için de
merkezi olan küçük güvenilir denetleyici ilkesini izler. Kanıt oluşturma
karmaşık olabilir; kabul ise açık denetleme kurallarıyla belirlenir.

1. Sabit bir kalkülüs terimleri, yargıları ve dönüştürme kurallarını
   belirtir.
2. Taktikler veya diğer üreticiler bu kalkülüs içinde terimler önerir.
3. Denetleyici her terimi iddia edilen tam türüne karşı doğrular.

Koşullu argüman kesindir: bu denetleme kuralları sağlamsa ve uygulamaları
ile yürütülmeleri bunları koruyorsa, kabul edilen bir terim belirtilen
varsayımlar altında biçimsel yargısını tesis eder. Bu argüman bir kaynak
çevirisini belgelemez veya bir çözücü tanığını yerel bir türetmeyle
değiştirmez. Daha geniş SMT ve kayıt defteri yollarının,
[çekirdek sınırı başvurusunda](../architecture/trusted-kernel.md) açıklanan
ek güven bağımlılıkları vardır.

En küçük denetleyici, kasıtlı olarak daha geniş derleyiciden daha küçük bir
dili destekler. Bu, sözleşmesinin incelenmesini kolaylaştırır ancak diğer
kanıt asistanlarına göre bir boyut veya sağlamlık üstünlüğü tesis etmez.
İyileştirme, kübik, modal ve SMT-aksiyomu terimleri, yalnızca uygulamaları
`verum_kernel` kasasını paylaştığı için kabul edilebilir hâle gelmez.

---

## 2. Katman A — `kernel_v0` (Verum tarafı önyükleme, 10 kural) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0`, güvenilir taban denetleyicisinin **Verum dili** yansımasıdır.
`core/verify/kernel_v0/` konumunda yer alır ve şunları içerir:

- Kanonik 10 kurallı bir bildirim (`rules/` altında her kural için bir
  `.vr` dosyası).
- `lemmas/` altında sağlamlık yardımcı savları (türetilmiş her yapısal
  yardımcı sav için bir dosya: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`,
  `cartesian.vr`).
- `judgment.vr` içinde kural başına yargı biçimleri (`context.vr` ve
  `core_term.vr` ile birlikte üst düzeyde).

On kural şunlardır:

| Dosya | Kural | Ne yaptığı |
|---|---|---|
| `rules/k_var.vr` | `K-Var` | Değişken arama `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Evren oluşturma `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Π-türü oluşturma `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | λ-soyutlama girişi |
| `rules/k_app_elim.vr` | `K-App-Elim` | Uygulama elemesi |
| `rules/k_sub.vr` | `K-Sub` | Evren birikimliliği |
| `rules/k_beta.vr` | `K-Beta` | β-dönüştürmesi `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-eşdeğerliği `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Sıkı pozitiflik (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Çerçeve aksiyomu kabulü |

Kaynak model, ham nesne dili terimlerini `core_term` üzerinden dışa açar.
`judgment` modülü, `Derivation` yapısının özel yüklerine sahiptir. Kural
işlevleri, bir sonuç oluşturmadan önce öncüllerinin bağlamlarını ve türlerini
denetler. Terimi bir tür olan bir türetmeyle `extend_context` kullanın.
Değişken arama, saklanan bağlayıcı türünü geçerli bağlama yükseltir. Evren
girişi, bir sonraki evren düzeyi `Int.MAX` değerini aştığında `None`
döndürür. Uygulama, argümanı değer kümesinde bağlayıcının yerine koyar ve
temsil edilemeyen bir dizini reddeder. Dönüştürme, yönlendirilmiş tanık
adımlarını özgün türetmenin taşıdığı türe karşı yeniden oynatır.

`term_of` ve `type_of` isteğe bağlı değerler döndürür. Bir pozitiflik tanığı
bir kurucu bildirimini tanımlar ve ne bir terime ne de bir türe sahiptir.
Bir ileri aksiyomun beyan edilmiş bir türü vardır ve mühürlü, bağlama bağlı
bir yetkilendirme gerektirir. Kaynak kütüphanenin bu tür yetkilendirmeler için
genel bir düzenleyicisi yoktur. Yerel kanıt denetleyicisi ve bildirim
denetimi, bu kaynak modüllerin tür denetiminden ayrı kanıt sağlar.

`verum audit --kernel-v0-roster` denetim kapısı bildirimi tarar ve her
kuralın karşılık gelen `.vr` dosyasına sahip olduğunu doğrular. Bildirim
ile dosya sistemi arasındaki sapma derleme hatasıdır.

`kernel_v0` kasıtlı olarak konak uygulama dilinde değil, Verum kaynağında
yazılmıştır. `core/verify/kernel_v0/` altında yazılan bildirim,
[diferansiyel çekirdek kapısındaki](./two-kernel-architecture.md) bildirim
destekli sarmalayıcı yuvası olan `KernelV0Kernel` tarafından tüketilir. Bu
yuva yapısal tür denetimini, bildirim denetim temizliğini, meta-sağlamlık
ayak izini ve kural başına katı-içsel (strict-intrinsic) dağıtımı sabitler;
gelecekteki sürümler ek olarak Verum bildiriminin kendisini öz-barındırılan
bir denetleyiciye derleyebilir.

---

## 3. Katman B — `proof_checker` (güvenilir taban) {#3-layer-b-proofchecker-the-trusted-base}

Güvenilir taban `proof_checker` modülünde yer alır ve genişletilmiş bir
Yapılar Kalkülüsü (Calculus of Constructions) uygular: bağımlı işlevler
(Π), bağımlı çiftler (Σ) ve içlemsel özdeşlik türleri (Id), birinci
dereceden tümevarımlı türler ve evren çok biçimli düzey ifadeleriyle saydam
yerel tanımlar.

Denetleme kuralları şunlardır:

| # | Kural | İmza (resmî olmayan) |
|---|---|---|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Dizin alanları ve kurucu alanları iyi biçimlendirilmiştir; alanlar beyan edilen evren içinde yer alır; özyinelemeli ve sonuç dizinleri dizin teleskopuna karşı denetlenir |
| 15 | T-Construct | Kurucu tam bildirime aittir; argümanları bağımlı alanlara karşı denetlenir ve sonuç dizinlerini belirler |
| 16 | T-Induct | Gerekçe (motive) tüm dizinler ve dizinlenmiş değer üzerinde değişir; her dal, özyinelemeli olarak dizinlenmiş hipotezler dâhil olmak üzere üretilen teleskopuna karşı denetlenir |
| 17 | T-Let | Değeri denetle, ardından gövdeyi bu saydam tanım kapsam içindeyken denetle |

Tanımsal eşitlik (T-Conv) `α + β + η + level-eq + ι` denetimini yapar;
burada `ι`, yol tümevarımının β-kuralı `J(_, h, refl) → h` ile β-izdüşümü
`fst(a, _) → a` / `snd(_, b) → b` kurallarıdır. Olağan tümevarım bir
kurucuda indirgenir ve yalnızca beyan edilmiş özyinelemeli alanlarda
özyinelemeli çağrılar ekler. Yerel bir tanım yakalamaya güvenli yerine koyma
ile açılır. Bağımlı çift η kuralı `(fst(p), snd(p))` ifadesini denetlenen
ortak türlerinde `p` ile özdeşleştirir; yeri değiştirilmiş veya yinelenmiş
bileşenleri özdeşleştirmez.

`Term` dili şu varyantları taşır:

| Varyant | Taşıdığı | Rol |
|---|---|---|
| `Var(i)` | de-Bruijn dizini `i` | bağlı değişken arama |
| `Universe(l)` | düzey ifadesi `l` | bir evren; `Universe(succ l)` içinde yaşar |
| `Pi(A, B)` | tanım kümesi + değer kümesi | bağımlı işlev türü `Π x:A. B` |
| `Lam(A, b)` | tür açıklamalı gövde | türlenmiş λ-soyutlama |
| `App(f, x)` | işlev + argüman | uygulama |
| `Sigma(A, B)` | tanım kümesi + değer kümesi | bağımlı çift türü `Σ x:A. B` |
| `Pair(a, b)` | her iki bileşen | çift kurucusu `(a, b)` |
| `Fst(p)` | çift | birinci izdüşüm |
| `Snd(p)` | çift | ikinci izdüşüm |
| `Id { ty, lhs, rhs }` | taşıyıcı + uç noktalar | özdeşlik türü `Id(A, a, b)` |
| `Refl(value)` | değer | yansıma kanıtı `refl a` |
| `J { motive, base, scrutinee }` | yüklem + temel durum + yol | uç noktaya bağlı eşitlik taşıması |
| `IdElim { motive, base, scrutinee }` | yola bağlı gerekçe + temel durum + yol | tabanlı özdeşlik tümevarımı (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | tam bildirim ve dizin teleskopu | dizinlenmiş veri türü kimliği |
| `Construct { data, constructor, args }` | bildirim + kurucu dizini + alanlar | sahip olunan kurucu uygulaması |
| `Induct { scrutinee, motive, cases }` | değer + sonuç ailesi + dallar | olağan bağımlı tümevarım |
| `Let { value, body }` | denetlenen değer + sıfır dizinini bağlayan gövde | saydam yerel tanım |

Veri türü kimliği yalnızca adını değil, tam bildirimi içerir. Bir kurucu
alanı `Value(type)`, `Dependent(type)`, `Recursive` veya
`RecursiveAt(indices)` olabilir. `Value` türleri çevreleyen bağlamı
kullanır; `Dependent` türleri ek olarak önceki her alan için bir bağlayıcı
görür ve en son alan sıfır dizinindedir. `Recursive` aynı dizinlenmemiş
bildirimi belirtir; `RecursiveAt` ise çevreleyen aileyi önceki alan
bağlamındaki dizinlere uygular. Her kurucu ayrıca tüm alanlarının bağlamında
sonuç dizinlerini sağlar. Dizin alanları daha önceki dizinlere bağlı
olabilir. Kurma işlemi her argümanı denetler ve sonucu bu dizinlerden
türetir; iddia edilen bir sonuç dizinine güvenmez. Tüm alan türleri
bildirimin evreni içinde iyi biçimlendirilmiş olmalıdır. Dallar her alanı
bildirim sırasıyla bağlar; alan özyinelemeli olduğunda hemen ardından
tümevarım hipotezi gelir. Sonraki bağımlı alanlar eklenen hipotezlere değil,
alan değerlerine başvurur. Bu temsil pozitifliği inşa yoluyla denetler ve
ileriye dönük ad takma adlarını kabul etmez.

Saydam yerel tanımlar denetlenen türlerini korur. Bir tanımı yeniden
kullanmak, gövdesini değerlendirmeden önce o türe karşı dönüştürmeyi
denetler; beklenen bağımlı çift aileleri yine de özgün girişin
denetlenmesini gerektirebilir. Yerine koyma denetleyicisi, çevrimsiz
tanımları ve türlerini özgün bağlayıcı çerçevelerinde paylaşımlı olarak
tutar. Zayıf baş indirgeme (weak-head reduction) bir tanımı yalnızca
değerine ihtiyaç duyulduğunda açar; dönüştürme her ek teleskop bağlayıcısını
izler. Bu, sözlüksel kapsamı ve mevcut indirgeme bütçesini korurken tüm
kanıt kütüphanelerinin her kullanıma genişletilmesini önler. Normalleştirme
denetleyicisi yerel teleskop bağlayıcılarını koruyarak yalnızca başvurulan
ortam yuvalarını yakalar. Lambda çıkarımı her tanım kümesini sırayla denetler
ve son bağımlı imzayı bir kez normalleştirerek çevreleyen her bağlayıcıda
tekrarlanan normalleştirmeyi önler.

Yerel kabul mekanizması girdi boyutunu, mantıksal düğümleri ve bağlayıcı
derinliğini fiziksel JSON iç içe geçmesinden ayrı olarak sınırlar.
Yalıtılmış çalışan ayrıca CPU ve duvar saati bütçeleri ile bir bellek
sonlandırma eşiği uygular. Herhangi bir kaynak bütçesinin aşılması kesin
olmayan bir ret ile sonuçlanır; asla kabul edilen bir kanıt veya karşı
örnek üretmez.

### 3.0 Evren çok biçimliliği — Düzey ifadeleri {#3-0-universe-polymorphism-level-expressions}

Evrenler düz bir 32 bitlik merdiven değildir; taşıyıcı, evren çok biçimli
şemaları destekleyen yapılandırılmış bir `Level` ifadesidir. Bir düzeyin
biçimleri şunlardır:

- **`Concrete(n)`** — bazı doğal `n` değerleri için kapalı bir `Type@n`
  düzeyi.
- **`Var(u)`** — çok biçimli şemalar tarafından kullanılan bir `Type@u`
  düzey değişkeni.
- **`Succ(l)`** — ardıl `l + 1`.
- **`Max(a, b)`** — iki düzeyin birleşimi `max(a, b)`.
- **`Offset(l, n)`** — birim başına bir ardıl düğümü ayırmak yerine kompakt
  olarak saklanan kesin toplama `l + n`.

Düzeyler üzerindeki eşitlik, ardılların ve maksimumların cebirsel
normalleştirmesini kullanır. Değerleri somut taşıyıcıya sığan kapalı
ifadeler bir `Concrete` düzeyine indirgenebilir. Bu taşıyıcının ötesindeki
bir ardıl kesin sembolik yapısını korumalıdır; onu en büyük somut düzeye
doyurmak farklı evrenleri özdeşleştirirdi. Doğrudan ve NbE denetleyicileri
bu düzey cebirini paylaşır, dolayısıyla yalnızca aralarındaki karşılaştırma
buradaki her kusuru tespit edemez. Bağımsız Lean referans denetleyicisi de
kompakt `Offset` ifadelerini çözer ve normalleştirir. Yeniden oynatma
kontrolleri büyük ve iç içe kaydırmaları, ortak önek çarpanlara ayırmayı,
somut taşmayı ve değiştirilmiş düzey sınırlarını kapsar. Her iki iletim
biçimi çözücüsü (wire decoder) de aralık dışı tamsayı alanlarını ve belirsiz
kurucu nesnelerini reddeder. Kompakt temsil sayısal kaydırmayla orantılı
işten kaçınır; sembolik olarak farklı ifadeler için eşitlik muhafazakâr
kalır.

Somut evren çıkarımı, sınırlı API’si tarafından temsil edilemeyen bir ardılı
yine de reddedebilir. Kesin sembolik normalleştirme, keyfî olarak büyük
düzeyler için tamlığı tesis etmez veya kaynak sınırlarını ortadan kaldırmaz.
Çözücü eski sayısal düzeyleri ve desteklenen yapılandırılmış biçimleri
kabul eder. `Offset` uygulamayan bir tüketici bu kurucuyu reddetmelidir;
onu doymuş bir somut düzey olarak yeniden yorumlamamalıdır. Denetleyici ve
sertifika biçimi kimlikleri doğrulama profilinde yer alır.

Çok biçimli bir `λ(A : Type@u). λ(x : A). x` şeması, her `u` düzey
değişkeni için `Π(A : Type@u). Π(_ : A). A` türünde tür denetiminden
geçer — çekirdeğin hiçbir zaman `u` değişkenini örneklendirmesi gerekmez.

Azami doygunluğa ulaşmış bir `Concrete(MAX)` temsil edilebilen bir somut
ardılına sahip değildir; bu nedenle `Universe(Concrete(MAX))`, katı evren
katmanlamasını koruyarak `Universe(Concrete(0))` değerine sarılmak yerine
`UniverseOverflow` ile reddedilir.

Çekirdek çift yönlü bir API sunar: `infer` bir bağlamda bir terim için tür
sentezler; `check` bir terimin belirli bir türe sahip olduğunu doğrular.
Birlikte on yedi kuralın tam tür denetleme disiplinini uygularlar.

### 3.1 Bu katmanın YAPMADIKLARI {#3-1-what-this-layer-does-not-do}

Kasıtlı bir kapsam kısıtlaması. Güvenilir taban şunları YAPMAZ:

- İyileştirme türlerini tür denetiminden geçirmez (`Int { p }` SMT gerektirir
  — güvenilir taban değil, daha geniş altyapı tarafından ele alınır).
- Uygulanan dönüştürme kurallarının ötesinde keyfî önermelere veya eşitliğe
  karar vermez.
- Kübik ilkelleri (HComp / Transp / Glue) tür denetiminden geçirmez — bunlar
  daha geniş çekirdeğin kural kümesi aracılığıyla güvenilir tabanın üzerinde
  katmanlanır.
- `@framework`-atıflı aksiyomları incelemez (bunlar uygulama grafiği
  denetiminin ele aldığı yapraklardır).
- Karşılıklı özyinelemeli veri türlerini ve iç içe veya işlev değerli
  özyinelemeli alanları desteklemez. Uzunluk dizinli vektörler dâhil birinci
  dereceden veri türleri ve dizinlenmiş aileler doğrudan desteklenir. Bir
  `kernel_v0` aksiyomu `proof_checker::Term` yapısını genişletmez.

Ödünleşim kasıtlıdır. Daha geniş bir çekirdek daha fazla programı doğrudan
kabul eder; daha dar bir çekirdek ise *bir inceleyicinin denetlemesi gereken
yüzeyi* küçültür. Verum bu ödünleşimi Π / Σ / Id ve birinci dereceden
yapısal tümevarımı dâhil ederek dengeler. Kübik işlemler, iyileştirmeler ve
daha zengin veri türü imzaları bu taşınabilir sertifika parçasından ayrı
kalır. Ne bir kural bildirimi ne de bir denetim etiketi eksik kanıtın yerini
tutar.

### 3.1a Güvenilir tabanda türetilen yapılar {#3-1a-derived-constructions-in-the-trusted-base}

Π / Σ / Id yapılarının tamamı çekirdek tarafından denetlenebilir olduğunda,
başka hiçbir kural eklemeden şunlar türetilebilir:

- `Σ x:A. B` (bağımlı olmayan Σ) olarak **tümel evetleme (conjunction)**
- `Σ x:A. P x` (bağımlı Σ) olarak **varoluşsal niceleyici**
- Eşitliğin **simetrisi**: `p : Id(A, a, b)` verildiğinde
  `J(λx. Id(A, x, a), refl_a, p)` ifadesi `Id(A, b, a)` türüne sahiptir
- İç içe `J` olarak **geçişlilik (transitivity)**
- Bir yol boyunca **taşıma (transport)**: `J(λx. P x, h, p)` ifadesi
  `h : P a` değerini `P b` türünde bir değere taşır
- `f` için **eşleşiklik (congruence)**: `λx. Id(B, f(a), f(x))` gerekçesi
  `refl_(f(a))` üzerinde `J` ile kapatılır

Bu türetmeler, kullanıcı onları adlandırdığında çekirdek tarafından
denetlenir; güvenilir tabanın bunları sözdizimsel olarak tanıması gerekmez.

İşlev kapsamlılığı (function extensionality) ayrı, açıkça seçilen bir
temeldir.
[`verum-native-funext/1` profili](/tr/docs/tooling/native-proof-replay#function-extensionality),
bağımlı işlevlerin eşitliğini oluşturmadan önce evrensel noktasal bir
kanıtı denetler. Varsayılan içlemsel profil ve `Certificate::verify` bu ek
kuralı reddeder. Kanıt terimi opak kalır; herhangi bir eşitlik yansıması
veya kanıt ilgisizliği (proof irrelevance) getirmez.

### 3.2 Bu katmanda `Certificate` yaşam döngüsü {#3-2-the-certificate-lifecycle-at-this-layer}

`Certificate`, güvenilir tabanın tükettiği yapılandırılmış tanıktır —
`term` kanıt terimi ve `claimed_type` terimin içinde bulunduğu iddia edilen
tür olmak üzere bir `(term, claimed_type)` çiftidir.

`verum check-proof file.vproof`, kapalı bir JSON sertifikası üzerinde
`Certificate::verify` işlevini çağırır. `metadata` alanı tanısaldır, ek
aksiyomların kaynağı değildir. `verum audit --proof-term-library`, reddeden
kontroller dâhil olmak üzere depoya eklenmiş sertifika koleksiyonunu
çalıştırır.

Kaynak detaylandırma (source elaboration) daha dar bir arayüzdür.
`from_theorem_decl` soysal/değer parametrelerini ve `requires` yan
tümcelerini reddeder; `from_fn_decl` ve `from_refined_type` kendi kaynak
biçimlerini reddeder. Bu, sadık bir AST çevirisi iddia etmeden açık biçimsel
hedef oluşturma ve kanıt terimi denetimini kullanılabilir bırakır. Bkz.
[kaynaktan hedefe sınırı](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` farklı bir yoldur: proje modüllerini tarar ve
seçilen iyileştirme, evren ve tutarlılık denetimleri için daha geniş
`KernelRecheck` ön yüzünü çağırır. Bu modüllerdeki her teoremin bu en küçük
kalkülüse çevrildiğine dair bir iddia değildir. Her raporda atlanan
dosyaları ve adı geçen gerçek denetleyiciyi inceleyin.

---

## 4. Katman C — `KernelRuleId` denetim kayıt defteri (7 kural) {#4-layer-c-kernelruleid-audit-registry-7-rules}

Üçüncü katman bir denetleyici *değildir* — meta-sağlamlık ayak izi sayımı
için bir **denetim kayıt defteridir**. `zfc_self_recognition` modülünde yer
alır. Yedi kanonik kural açık bir ZFC + erişilemez (inaccessible)
ayrıştırması taşır:

| Etiket | Amaç |
|---|---|
| `K-Refine` | derinlik-sıkı kavrama |
| `K-Univ` | evren tutarlılığı |
| `K-Pos` | sıkı pozitiflik (Berardi 1998) |
| `K-Norm` | güçlü normalleştirme |
| `K-FwAx` | çerçeve aksiyomu kabulü (yalnızca Prop) |
| `K-Adj-Unit` | α ⊣ ε birim özdeşliği (Diakrisis 108.T) |
| `K-Adj-Counit` | α ⊣ ε eş-birim özdeşliği |

Her kuralın `required_meta_theory()` yöntemi, kuralın dayandığı beyan
edilmiş ZFC aksiyomlarını (`ZfcAxiom::full_list()` içindeki 9 aksiyomdan)
ve erişilemezleri (`InaccessibleLevel = { Kappa1, Kappa2 }` içinden)
döndürür:

| Kural | ZFC aksiyomları | Erişilemezler | Atıf |
|---|---|---|---|
| K-Refine | Separation, Replacement, Foundation | — | Kavrama üzerinde derinlik katmanlaması (Yanofsky 2003) |
| K-Univ | Replacement, Pairing, Union, PowerSet | κ_1 + κ_2 | Grothendieck-evreni modeli: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (∞-kategori sınıflandırıcısı için konak) |
| K-Pos | Foundation, Separation | — | Berardi 1998: pozitif olmayan özyineleme ⇒ ⊥; engelleme kanıtı ∈-tümevarımı (Foundation) kullanır |
| K-Norm | Foundation, Replacement, Separation | κ_1 | Huber 2019 + K-FwAx yan koşulu; sonlu ötesi SN modeli U_κ_1 içinde yaşar |
| K-FwAx | Pairing, Union, Separation | — | Yalnızca Prop kabulü; Pairing+Union aksiyom kümesini kurar, Separation gövde türünü kapılar |
| K-Adj-Unit | Replacement, Pairing, Union | κ_1 | α ⊣ ε birimi (Diakrisis 108.T); U_κ_1 içinde modellenen (∞,1)-kategorik eşleniklik |
| K-Adj-Counit | Replacement, Pairing, Union | κ_1 | α ⊣ ε eş-birimi (Diakrisis 108.T); Unit ile aynı eşleniklik biçimi |

Yedi kuralın birleşimi alındığında çekirdek, **9 ZFC aksiyomundan 6’sına** —
Pairing, Union, Separation, Replacement, Foundation, PowerSet — ve **2
güçlü erişilemez kardinale** (κ_1 ve κ_2) uzanır. Extensionality, Infinity
ve Choice mevcut hiçbir çekirdek kuralı tarafından kullanılmaz. Dolayısıyla
yedi kuralın birleşimi, kanonik “ZFC + 2-erişilemez” tabanının kesin bir alt
kümesidir; meta-sağlamlık kararının
(bkz. [§4.1](#4-1-the-kernel-meta-soundness-predicate)) sağlanabilir
olmasını sağlayan da budur.

### 4.1 Çekirdek meta-sağlamlık yüklemi {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition`, her çekirdek kuralının `required_meta_theory()`
değerini dolaşan ve her gereksinimin ZFC + 2-erişilemez tarafından
**sınırlandığını** (eşitlik değil, küme kapsama) doğrulayan bir
`kernel_meta_soundness_holds()` yüklemi sunar. Dokuz aksiyom + iki
erişilemez tabanının tamamı, çekirdeğin taahhüt ettiği tavan alandır; gerçek
altı aksiyom + iki erişilemez ayak izi ise denetim akümülatörünün
raporladığıdır.

Bu, beyan edilen gereksinim tablosu üzerinde bir ilke denetimidir. Bu
tablodan normalleştirme, tutarlılık veya anlamsal sağlamlık türetmez.
Uygulama bunu [yansıma kulesinin](./reflection-tower.md) `REF^0` aşaması
için temel denetim koşulu olarak kullanır.
[MSFS Teorem 9.6 / 8.2 / 5.1](./reflection-tower.md) katmanı bunu daha
yüksek aşamalara genişletir.

---

## 5. Çoklu çekirdek diferansiyel katmanı {#5-the-multi-kernel-differential-layer}

Katman B, `proof_checker_nbe` içinde alternatif bir algoritmaya ve
`KernelV0Kernel` içinde bildirim destekli bir sarmalayıcıya sahiptir. İkincisi
önce `Certificate::verify` işlevini çağırır, ardından önyükleme
bildirimlerini ve ilkeyi denetler. Bu nedenle doğrudan denetleyicinin terim
kararını paylaşır ve yerine koyma veya dönüştürmenin bağımsız bir üçüncü
uygulaması değildir. Doğrudan ve NbE uygulamaları ayrıca `Term`, `Level` ve
hata temsillerini de paylaşır; bağımsızlık algoritmiktir ve belirtilmiş bir
kapsama sahiptir.

Diferansiyel katman
[Üç çekirdekli mimari](./two-kernel-architecture.md) belgesinde ayrıntılı
olarak açıklanmıştır. Özetle:

- `verum audit --differential-kernel` — kanonik sertifika bataryasını
  (`CanonicalCert::accept` / `CanonicalCert::reject` girdilerinden
  oluşturulan `verum_kernel::canonical_battery::canonical_battery()`) her üç
  çekirdek üzerinden çalıştırır.
- `verum audit --differential-kernel-fuzz` — bir fuzz-tohum listesi (kanonik
  bataryanın kabul yolu sertifikaları + daha derin bir K-birleştirici tohumu;
  bkz. `verum_kernel::differential_fuzz::seed_certificates`) üzerinde
  yineleme başına 1–3 mutasyonu zincirler, herhangi bir anlaşmazlığı
  açgözlü 1 öğe çıkarma yoluyla en küçük başarısız duruma otomatik olarak
  küçültür ve mutasyon başına / tohum başına / zincir uzunluğu kapsam
  enstrümantasyonunu ortaya çıkarır. Bkz.
  [özellik-fuzz](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — aynı kanonik bataryayı Rust
  çekirdeği ve bir Lean ReferenceChecker yürütülebilir dosyası üzerinden
  çalıştırır; karar bazında mutabakat doğrulanır.
- Bir canlılık pimi olarak *sentetik her-zaman-kabul-et* yuvası kayıtlıdır:
  diferansiyel kapı boşa çalışmaz, çünkü sentetik yuva reddedilen
  sertifikalarda gerçek çekirdeklerle anlaşmazlığa *düşmelidir*.

Mutabakat, test edilen parça üzerinde yararlı bir gerileme kanıtıdır.
Paylaşılan kusurları dışlamaz veya tüm girdiler üzerinde tamlık tesis etmez.

---

## 6. Çekirdek kayıt defteri örüntüsü {#6-the-kernel-registry-pattern}

Üç kural katmanı + diferansiyel katman + gelecekteki Verum öz-barındırılan
çekirdeği bir **çekirdek kayıt defteri** (`kernel_registry` modülü)
aracılığıyla iş birliği yapar. Kayıt defteri tek tip bir `KernelChecker`
niteliği (`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`)
sunar; böylece denetim ardışık düzeni, hangisinin hangisi olduğunu
umursamadan kayıtlı her çekirdeği sorgulayabilir.

Çekirdek başına kararlar `Result<(), CheckError>` biçimindedir (kabul =
`Ok`, ret = tipli bir `CheckError` ile `Err`). Diferansiyel kapı
`KernelRegistry::verify_all(cert)` işlevini çağırır; bu işlev
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`
döndürür ve burada `AgreementVerdict` dört varyanta sahiptir: `Unanimous`
(tüm çekirdekler kabul etti), `UnanimousReject` (tüm çekirdekler reddetti),
`Disagreement { accepting, rejecting }` (çekirdekler ayrıştı) veya
`Incomplete` (tam bir oybirliği kararı yok). Anlaşmazlık
bir inceleme sinyalidir. Bir uygulama hatasını, bir ilke uyumsuzluğunu veya
farklı tamamlanma sınırlarını ortaya çıkarabilir; rapor her kabul etmeme
durumunu yanlışlık olarak birleştirmek yerine nedeni korumalıdır.

Dolayısıyla yeni bir çekirdek eklemek artımlıdır (additive) — örneğin Verum
öz-barındırılan çekirdeği çalıştırılabilir hâle geldiğinde denetim ardışık
düzeninin değişmesi gerekmez; yalnızca kayıt defteri kaydı değişir.

---

## 7. Çerçeve aksiyomu katmanı {#7-the-framework-axiom-layer}

Çerçeve aksiyomu bildirimleri varsayımları kaynaklarla ilişkilendirir.
`verum audit --framework-axioms` komutu proje bildirimlerini tarar ve
çerçeve atıflarını raporlar. Kapsamı taranan girdidir; tam geçişli
bağımlılık kapsamı ayrıca denetlenmelidir.

Bir atıf başka bir derlemdeki bir teoremi tanımlayabilir, ancak tek başına
o teoremin biçimsel kanıtını veya Verum kalkülüsüne bir yorumlamasını
sağlamaz. Tüketiciler hem atıfı hem de kanıt türünü saklamalıdır. En küçük
sertifika dilinde çerçeve aksiyomu kurucusu yoktur; varsayımlar biçimsel
ifadesinde açık olmalı veya başka bir profil kullanılmalıdır.

---

## 8. Kod üretimi doğrulama beyanı katmanı {#8-the-codegen-attestation-layer}

Kaynak düzeyindeki bir program hakkındaki kanıt ile derlenmiş ikili
dosyasının aynı davranışı koruduğuna dair kanıt farklı yükümlülüklerdir.
`codegen_attestation` derleyici geçişlerini ve bunların beyan edilen
benzetim (simulation) değişmezlerini kaydeder. `DischargeStatus` türü;
yapısal kanıtı, çerçeve atfını, adlandırılmış açık bir yükümlülüğü ve
doğrulama beyanı olmamasını birbirinden ayırır.

CompCert veya Vellvm’e yapılan bir başvuru, onların sonuçlarını Verum’un
uygulaması için örneklendirmez. Tamamlanmış bir koruma iddiası; gerçek
kaynak/hedef anlambilimini, uygulanan dönüşümü ve bunları birbirine
bağlayan denetlenmiş bir benzetim teoremini gerektirir. Denetim ilkesi
atıflı bir durumu kabul edebilir; bilgi sistemi tüketicileri bunu yerel
olarak yeniden oynatılmış bir kanıttan ayrı tutmalıdır.

---

## 9. Güven devri özeti {#9-the-trust-delegation-summary}

Kapalı ve en küçük bir sertifika; uygulanan kalkülüse, çözücüsüne ve
yürütme ortamına karşı denetlenir. Biçimsel ifadesi de amaçlanan iddiayla
eşleşmelidir. Bunlar o belirli yolun bağımlılıklarıdır; MSFS sınıflandırma
sonuçları ve çerçeve kaynakçaları yalnızca kasanın başka bir yerinde
göründükleri için ek kanıt öncülleri hâline gelmezler.

Daha geniş doğrulama yolları kendi kayıtlı varsayımlarını ve çözücü/çeviri
bağımlılıklarını korur. Gereksinim tüm yollar tarafından paylaşılan evrensel
bir “doğrulandı” etiketi değil, açık köken (provenance) bilgisidir. İlgili
makbuz sözleşmesi için [Noesis bütünleşme profiline](./knowledge-systems.md)
bakın.

---

## 10. Çapraz başvurular {#10-cross-references}

- [Üç çekirdekli mimari](./two-kernel-architecture.md) — Katman B’yi
  `proof_checker_nbe` karşısında çalıştıran diferansiyel katman.
- [Yansıma kulesi](./reflection-tower.md) — Katman C’nin üzerindeki MSFS
  temelli meta-sağlamlık katmanı.
- [Çerçeve aksiyomları](./framework-axioms.md) — atıf envanteri.
- [Sağlamlık kapıları](./soundness-gates.md) — her denetim kapısının
  yüklem düzeyinde biçimselleştirilmesi.
- [Denetim protokolü](../architecture-types/audit-protocol.md) — 52
  kapılık tam denetim kataloğu (artı `--no-coord` ve `--docker`
  değiştiricileri; `AuditGateRegistry::with_builtin_gates` içinde kayıtlı
  28 yerleşik `AuditGate` nitelik uygulaması).
- [Mimari → güvenilir çekirdek](../architecture/trusted-kernel.md) — ayrı
  kalkülüs, çözücü ve varsayım sınırları.
- [Mimari → SMT bütünleşmesi](../architecture/smt-integration.md) — arka
  uçları değiştirmek için bütünleşme noktaları.

---
sidebar_position: 11
title: Taktik kataloğu
description: "Verum belgeleri: Taktik kataloğu."
locale: "tr"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/tr/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Endüstriyel düzeyde taktik birleştirici kataloğu {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Bu sayfa Verum'un taktik sistemi için eksiksiz başvurudur —
daha önce hiç teorem kanıtlamamış bir geliştirici için yazılmıştır.
İlk ilkelerden başlarız (*taktik* nedir? neden onlara ihtiyaç
duyarız?), hedef yığını zihinsel modelini kurarız ve ancak ondan
sonra 15 kurallı birleştiriciye (combinator) ve bunların cebirsel
yasalarına ineriz.

Sonunda şunları biliyor olacaksınız:

- Bir kanıt hedefinin ne olduğunu ve Verum'un onu nasıl temsil
  ettiğini.
- Kanıtların neden her adımda çekirdek tarafından denetlenerek
  her seferinde bir taktikle kurulduğunu.
- Herhangi bir Verum kanıtını oluşturmak için birleşen 15 kurallı
  birleştiriciyi.
- Kanıt sadeleştiricisinin taktik ifadelerini kurallı biçime
  getirmek için kullandığı 12 cebirsel yasayı.
- `verum tactic list / explain / laws` komutlarının kataloğu
  programatik olarak nasıl sunduğunu.

Coq / Lean / Isabelle'i zaten biliyorsanız, doğrudan
**[15 kurallı birleştirici](#the-15-canonical-combinators)**
bölümüne geçebilirsiniz. Daha önce hiç kanıt yazmadıysanız,
buradan başlayın.

---

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir bir `fn main()` ile aynı modülde iki cebirsel özdeşlik
teoremini `proof by auto` ile kanıtlayın:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Taktik nedir? {#what-is-a-tactic}

Bir **teorem**, bir iddiadır: "her `x` tamsayısı için, eğer `x > 0`
ise `succ(x) > 0` olur". Bir **kanıt** ise iddiayı haklı çıkaran
inşadır.

Kanıt desteği olmayan bir programlama dilinde iddia yalnızca bir
yorum satırıdır. Verum'da teoremi kanıtıyla birlikte yazarsınız ve
**çekirdek** — Verum'un küçük, güvenilir çekirdeği — kanıtı
yalnızca her çıkarım adımı geçerliyse kabul eder. Çekirdek kabul
ettiğinde teorem sonsuza kadar derlemin parçası olur ve gelecekteki
hiçbir düzenleme onu bozamaz.

Peki kanıtı nasıl *inşa edersiniz*? Tüm kanıt terimini elle
yazabilirdiniz — her değişken bağlamasını, her tür yükseltmesini,
her çekirdek kuralı çağrısını. Tek satırlık bir teorem için bu
sorun olmaz; gerçek bir derlem içinse yazılamaz durumdadır. Tipik
bir Verum teoremi arka planda onlarca çekirdek kuralı uygulaması
üretir.

Bir **taktik**, "geçerli hedef üzerinde bu kanıt adımını çalıştır"
diyen küçük bir yönergedir. Örnekler:

- `intro` — "hedef `forall x. P(x)` ise `x`i tanıt ve hedefi
  `P(x)`e indirge."
- `apply succ_pos` — "`succ_pos` yardımcı savı sonucu hedefimle
  eşleşen bir şeyi kanıtlar; onu kullan."
- `auto` — "standart otomasyonu dene: sadeleştirme, yansıma
  (reflexivity), karar yordamları vb."

Kanıtları **taktik dizileri** olarak yazarsınız. Çekirdek her
taktiğin üzerinden geçer, etkisini doğrular ve ya kabul eder
(hedef kapatılır) ya da reddeder (bir hata size neyin yanlış
gittiğini söyler). Hiçbir zaman doğrudan çekirdek terimleri inşa
etmezsiniz — taktikler bunu sizin yerinize yapar.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // x ve x > 0 hipotezini tanıt
        apply add_pos_pos        // succ(x) = x + 1; her iki terim de pozitif
        auto                     // kalan sıradan hedefleri kapat
    };
```

Üç taktik → çekirdek tarafından kabul edilen teorem. Görünürde
ham kanıt terimi yok.

---

## Hedef yığını modeli {#the-goal-stack-model}

Çekirdek bir kanıtı denetlemeye başladığında size tek bir
**hedef** sunar: kanıtlamaya çalıştığınız teorem (yerel bağlamla
— kapsamdaki değişkenler, hipotezler, yardımcı savlar — birleşen
`ensures` yan tümcesi).

Her taktik şu üç şeyden birini yapar:

1. **Hedefi kapatır** — çekirdek bu hedef için kanıtı tamamlandı
   olarak işaretler. Yeni iş kalmaz.
2. **Hedefi daha küçük bir hedefle değiştirir** — ör. `P -> Q`
   üzerindeki `intro`, hedefi `Q`ya indirger (`P`, hipotez bağlamına
   taşınır).
3. **Hedefi birden çok hedefe böler** — ör. `A ∧ B` üzerindeki
   `split`, iki hedef üretir: `A` ve `B`. Her biri ayrı ayrı
   kapatılmalıdır.

Bu nedenle herhangi bir anda kanıt durumunuz bir **açık hedefler
yığınıdır**. Kanıt gövdesi yığın boş olarak bitmelidir. Bir taktik
üç hedeften birini kapatırsa geriye ikisi kalır; sonraki taktik
yığının en üstündeki üzerinde çalışır.

Bu, aşağıdaki **odaklanma birleştiricilerinin** (`all_goals`,
`index_focus`, `named_focus`, `per_goal_split`) temelidir:
dikkati yalnızca en üstteki yerine açık hedef yığını boyunca
yönlendirmenizi sağlarlar.

---

## "Çekirdek denetimli" ne anlama gelir? {#what-does-kernel-checked-mean}

Verum **LCF ilkesini** izler: kanıt terimlerini inşa etmek için
yalnızca küçük bir çekirdeğe güvenilir. Ne kadar zekice olursa
olsun her taktik, sonunda çekirdeğin denetlediği bir çekirdek
kuralı uygulaması yayar. Çekirdek reddederse taktik başarısız olur
— sahte bir kanıtı kaydetmenin hiçbir yolu yoktur.

Bu şu anlama gelir:

- Hatalı bir kullanıcı tanımlı taktik yüksek sesle başarısız
  olabilir ama yanlış bir teorem üretemez.
- LLM tarafından üretilen bir kanıt adımı (bkz. **[LLM taktik
  protokolü](/tr/docs/tooling/llm-tactic)**) çekirdek tarafından
  yeniden denetlenir; LLM halüsinasyonları derlemi kirletemez.
- Yanlış yapılandırılmış bir otomasyon (`auto`nun yanlış bir terim
  döndürmesi) kanıt kaydedildikten sonra değil, sınırda yakalanır.

Çekirdek küçüktür (sabit bir çıkarım kuralları kümesi — taşınabilir yerel
`proof_checker` içinde 17 türlendirme ve dönüştürme kuralı, `verum audit
--kernel-rules` tarafından yüzeye çıkarılan 25 denetlenmiş kural ve
`verum_kernel::proof_tree::KernelRule` içinde 38 türlendirilmiş varyant; bkz.
**[Güvenilir çekirdek](/tr/docs/verification/trusted-kernel)**). Bu sayfada
okuduğunuz her şey çekirdeğin **dışındadır**: taktikler, birleştiriciler,
sadeleştiriciler, kanıt araması. Çekirdek hangi taktiğin bir terim ürettiğini
umursamaz; yalnızca terimin iyi biçimlendirilmiş (well-formed) olduğunu
denetler. Verum'un güven sınırını sıkı tutan şey bu ayrımdır.

---

## Neden birleştiriciler? {#why-combinators}

Küçük bir taktik kümesi tekil hedefleri ele alır, ancak onları
birleştirmeniz gerekir: "bunu yap, sonra şunu"; "bunu dene;
başarısız olursa şunu dene"; "hedef değişmeyi bırakana kadar
bunu yinele"; "kalan her hedef üzerinde bunu yap". Bu
birleşimler **birleştiricilerdir (combinators)**.

Verum tam olarak 15 kurallı birleştiriciyle gelir; çünkü bunlar
örtüşme ve boşluk olmadan her birleştirme örüntüsünü kapsar:

| Gereksinim | Birleştirici |
|---|---|
| iki taktiği sırayla çalıştır | `seq` (`a ; b`) |
| `a`yı dene; başarısız olursa `b`yi dene | `orelse` (`a \|\| b`) |
| birkaç alternatifi dene, işe yarayan ilkini tut | `first_of` (`first { … }`) |
| bir taktiği sabit noktaya kadar çalıştır | `repeat` |
| aynısı ancak bir sayıyla sınırlı | `repeat_n` |
| bir taktiği dene; başarısız olursa hiçbir şey yapma | `try` |
| hedefi tamamen kapatmayı taahhüt et | `solve` |
| hiçbir şey yapmadan her zaman başarılı olan bir taktik | `skip` |
| her zaman başarısız olan bir taktik | `fail` |
| her açık hedef üzerinde bir taktik çalıştır | `all_goals` |
| i-inci açık hedefe odaklan | `index_focus` |
| etiketle bir hedefe odaklan | `named_focus` |
| dalları açık hedefler arasında bire bir bölüştür | `per_goal_split` |
| ileri yönlü tarzda bir ara olgu tanıt | `have` |
| bir yardımcı savı açık argümanlarla uygula | `apply_with` |

Birlikte küçük ve eksiksiz bir cebir oluştururlar. Kanıt
sadeleştiricisi, çekirdek görmeden önce taktik ifadelerini kurallı
biçime getirmek için aşağıdaki cebirsel yasaları kullanır —
`skip ; t` ifadesi `t`ye, `(t || u) || v` ifadesi `t || (u || v)`ye
dönüşür ve böyle devam eder.

---

## Uçtan uca çalışılmış örnek {#end-to-end-worked-example}

Yalnızca kurallı birleştiricileri kullanarak sıfırdan bir teorem
kanıtlayalım.

İddia: **her x tamsayısı için, eğer x pozitifse x + 1 de
pozitiftir**.

```verum
mount core.proof.tactics.*;          // standart taktikleri kapsama al

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Adım 1: `x > 0` hipotezini yerel bağlama
        // adlandırılmış bir `h` hipotezi olarak tanıt.
        intro h

        // Adım 2: Basit aritmetik kullanarak hedefi yeniden yaz.
        // `linarith` tamsayılar üzerinde doğrusal aritmetik için
        // bir karar yordamıdır — `h : x > 0`ı görür ve
        // `x + 1 > 0`ı kanıtlar.
        linarith
    };
```

İki taktik. Çekirdek bunların üzerinden geçer:

- `intro h` — `forall x. x > 0 -> x + 1 > 0` (detaylandırılmış
  hedef) ifadesini görür; `x`i tanıtır ve `x > 0`ı `h` olarak
  bağlar; yeni hedef: `x + 1 > 0`.
- `linarith` — kapsamda `h : x > 0` ile `x + 1 > 0` hedefini
  görür; doğrusal aritmetik karar yordamını çalıştırır; kapalı bir
  kanıt üretir; hedef yığını artık boştur.

Kanıt tamamlandı. Çekirdek sertifikayı yayar, kapanım özeti
(closure hash) kaydedilir (bkz. **[Artımlı önbellek](/tr/docs/tooling/incremental-cache)**)
ve teorem kalıcı olarak derlemin parçası olur.

Yanlış bir taktik yazarsanız — örneğin `apply some_nonsense_lemma`
— çekirdek size hangi adımın neden başarısız olduğunu söyleyen
yapılandırılmış bir ret üretir. Bu retleri eyleme geçirilebilir
düzeltmelere dönüştüren yapılandırılmış öneri motoru için bkz.
**[Kanıt onarımı](/tr/docs/tooling/proof-repair)**.

---

## 15 kurallı birleştirici {#the-15-canonical-combinators}

Katalog, Verum'un taktik sistemi için **tek gerçek kaynağıdır**.
IDE tamamlaması, belge üreticisi, kanıt sadeleştiricisi ve CI
biçim sabitlemesi hep buradan okur. `verum tactic` alt komutu
kataloğu programatik olarak sunar.

### Kategoriler {#categories}

15 birleştirici 5 kavramsal kategoride gruplanır:

| Kategori | Üyeler | Rol |
|---|---|---|
| **identity** | `skip`, `fail` | `seq` / `orelse` için birim öğeler (cebirsel yansızlık). |
| **composition** | `seq`, `orelse`, `first_of` | Birden çok taktiği tek bir taktikte birleştirir. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Değerlendirme akışını denetler (döngüler, yumuşak başarısızlık, tam kapatma koruması). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Dikkati açık hedef yığını boyunca yönlendirir. |
| **forward** | `have`, `apply_with` | Lean / SSReflect tarzı ileri yönlü zincirleme. |

`verum tactic list --category <C>` kategoriye göre filtreler;
`verum tactic explain <name>` tek bir birleştirici için tam
belgeyi verir.

### Özdeşlik {#identity}

#### `skip` {#skip}

Özdeşlik taktiği. Her zaman başarılı olur, kanıt durumunu
değiştirmeden bırakır. `seq` için birim öğedir: `skip ; t ≡ t ≡ t ; skip`.

`skip`i tek başına neredeyse hiç yazmazsınız, ancak koşullu
birleştiricilerde yük taşıyıcıdır:

```verum
if has_hypothesis(h) { intro } else { skip }
```

`h` kapsamdaysa `intro` çalışır; aksi halde koşullu ifade bir
etkisiz işleme (no-op) çöker.

#### `fail` {#fail}

Her zaman başarısız olan taktik. `orelse` için birim öğedir:
`fail || t ≡ t`. "Hiçbir şey yapmamaya" düşmenin hata olacağı
zincirlerde kullanıcıyı başarılı bir dal sağlamaya zorlar:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      Hedefi KAPATMALIDIR; yedek yok.
```

### Birleştirme {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Sıralı birleştirme: `t1`i çalıştır, ardından ortaya çıkan her alt
hedef üzerinde `t2`yi çalıştır. Birleşmelidir (associative);
sadeleştirici sağa-birleşmeli biçime kurallılaştırır.

```verum
intro ; split ; auto
```

Bu, `intro`yu çalıştırır, ardından her açık hedefte `split`i,
ardından ortaya çıkan her hedefte `auto`yu çalıştırır.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Seçim: `primary`yi dene; başarısız olursa `fallback`i dene. İlk
başarı kazanır. Dağıtım (dispatch) zincirlerinde yoğun kullanılır:

```verum
ring || nlinarith
```

`ring` hızlıdır ancak yalnızca halka özdeşliklerini işler;
`nlinarith` daha yavaştır ancak daha geneldir. Önce `ring`i dene;
başarısız olursa yedeğe düş.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Bir liste üzerinde ilk-başarı seçimi. İç içe `orelse` ile
eşdeğerdir ancak üç ve üzeri alternatifte daha rahat okunur. Tekil
biçim çöker: `first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Virgüllü liste biçimini de kabul eder:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Denetim {#control}

#### `repeat` {#repeat}

Sınırsız yineleme. Sabit noktada veya gövde başarısız olduğunda /
ilerleme kaydetmediğinde durur. Sonlanma, kanıt-durumu yöneticisinin
"hedef-değişmedi" algılayıcısı tarafından garanti edilir — durumu
ilerletmeyen her taktik döngüyü durdurur.

```text
repeat { simp ; rewrite_with(assoc) }
```

Bu, terim kararlı hale gelene kadar sadeleştirmeyi ve yeniden
yazmayı sürdürür.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Sınırlı yineleme; `body`yi en fazla `count` kez çalıştırır.
Sadeleştiricinin yararlandığı iki cebirsel kısayol:

- `repeat_n(0, t) ≡ skip` — sıfır yineleme hiçbir iş yapamaz, bu
  nedenle çöker.
- `repeat_n(1, t) ≡ t` — tek yineleme yalnızca gövdenin kendisidir;
  döngü ek yükü yalnızca `n ≥ 2` olduğunda gözlemlenebilir.

#### `try` (`try { t }`) {#try-try-t}

Yumuşak başarısızlık. `body`yi çalıştırır; başarısız olursa kanıt
durumu değişmez ve `try` yine de başarılı olur. `t || skip`
olarak açılır (desugar).

```verum
try { norm_num } ; auto
```

Uygulanabiliyorsa `norm_num`ı çalıştır; aksi halde durumu olduğu
gibi bırak ve devam et. "Olsa iyi olur" öneki olarak kullanışlıdır.

#### `solve` (`solve { t }`) {#solve-solve-t}

**Tam kapatma koruması.** `body`yi çalıştırır; herhangi bir hedef
açık kalırsa tüm taktiği BAŞARISIZ sayar. Bu, bir birleştiricinin
bildirebileceği en güçlü sözleşmedir: odaklanılan hedefi tamamen
kapatmayı taahhüt eder.

```verum
solve { intro ; auto }   // hedefi tamamen kapatmayı taahhüt eder
```

Cebirsel yasa: hedefler boş olmayan biçimde kaldığında `solve {
skip } ≡ fail`. Tam kapatma beklediğiniz kanıt yapraklarında
`solve` kullanın — "otomasyonunuz" yanlışlıkla bir hedefi açık
bırakırsa, `solve` kanıtın sessizce yarı-başarılı olmasına izin
vermek yerine bunu yüzeye çıkarır.

### Odaklanma {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

`body`yi her açık hedefe bağımsız olarak uygular. `body` herhangi
bir hedefte başarısız olursa başarısız olur. Çoğunlukla dallanan
taktiklerle eşleştirilir:

```verum
split ; all_goals { auto }
```

`split` iki hedef (`A` ve `B`) ürettikten sonra `all_goals { auto
}` her biri üzerinde `auto`yu çalıştırır.

`all_goals { skip } ≡ skip` — her hedefe `skip` uygulamak
işlemsel olarak etkisiz bir işlemdir.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

`i`-inci hedefe odaklanır (1-tabanlı). `body`yi yalnızca o hedef
üzerinde çalıştırır; diğer hedefler sonrası için korunur.

```text
split ; 1: { auto } ; 2: { ring }
```

`split` iki hedef ürettikten sonra ilkinde `auto`yu, ikincisinde
`ring`i çalıştırın.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

`label` etiketli hedefe odaklanır. Hedef etiketleri `intro_as` /
`case` tanıtımlarından gelir.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

`destruct h` iki adlandırılmış hedef (`left` ve `right`)
ürettiğinde, her işleyici yalnızca kendi etiketli dalında çalışır.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Dalları açık hedeflere bire bir dağıtır. Hedef sayısı dal
sayısından farklıysa başarısız olur — sıkı eşleşme kasıtlıdır:
hedef sayısı beklenenden az olduğunda bir dalı sessizce düşürmek
mantık hatalarını gizler.

```verum
split ; [ auto ; ring ]
```

İlk dal ilk hedefi, ikinci dal ikinci hedefi işler. `split` iki
yerine üç hedef ürettiyse taktik anında başarısız olur.

### İleri yönlü {#forward}

İleri yönlü tarzdaki birleştiriciler, kanıtın geri kalanının
adıyla anabileceği ara olgular tanıtır. Bu, hedeften geriye doğru
çalışan geriye yönlü zincirlemeyle (`intro` / `apply`) karşıtlık
oluşturur.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

İleri yönlü hipotez tanıtımı. `T`yi `proof` aracılığıyla kanıtlar,
onu `h` olarak bağlar ve özgün hedefle devam eder.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Bundan sonra `h`, kanıtın ilerleyen kısımlarında anabileceğiniz bir
hipotezdir. `proof`, `T`yi kapatmazsa başarısız olur — bağlanan ad
yalnızca başarı durumunda kapsama girer.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Açık örneklemeli yardımcı sav uygulaması. Tür çıkarımı doğru
tanığı seçemediğinde kullanılır. Argümanlar bildirim sırasına göre
yardımcı savın tür değişkenlerinin yerine geçer; uyumsuz
argüman sayısı (arity) anında başarısız olur.

```text
apply add_comm with [a, b]
```

Ruh olarak `apply add_comm; instantiate(a); instantiate(b)` ile
eşdeğerdir, ancak tek satırdadır.

---

## 12 cebirsel yasa {#the-12-algebraic-laws}

Kanıt sadeleştiricisi, değerlendirmeden önce taktik ifadelerini
kurallılaştırmak için bu özdeşliklerden yararlanır. Bunları
anlamak bir kanıt terimini okurken veya hata ayıklarken yararlıdır
— sadeleştirici yazdığınız şeyi yeniden yazmış olabilir.

| Yasa | İfade |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Her yasa, aşağıdaki JSON şemasında katılan birleştiricilerine
anahtarlanmıştır.

:::note{title="Bu yasalar için &quot;geçerlidir&quot; ne anlama gelir"}
On ikiden sekizinin, bunları birleştirici ağaçlarının yapısal
eşitliği üzerinde karara bağlayan adanmış bir yüklemi
(`crates/verum_smt/src/tactic_laws.rs` içindeki
`check_andthen_left_identity` ve kardeşleri) vardır; diğer dördü
ise `normalize()` üzerinden çalıştırılır. Bir birim test paketi
bunları ilkel taktikler üzerinde kapsar ve bunlardan ikisi
envanterin kendisini — yani `SIMPLIFIER_APPLIES`ın tam olarak on
iki girdi içerdiğini ve her katalog yasasının burada yer aldığını —
sabitleyerek bir yasanın sessizce yalnızca belgeye özgü kalmasını
önler.

Bunlar, sadeleştiricinin onları tükettiği düzey olan **birleştirici
cebiri üzerindeki yeniden yazma kuralı özdeşlikleri** olarak
denetlenir. Kanıt durumları üzerindeki anlamsal denklikler olarak
makineyle denetlenmezler: taktik birleştiricilerinin bugün Verum
tarafında bir kanıt derlemi yoktur ve `core/proof/tactics/` hiç
`theorem` içermez.
:::

---

## CLI yüzeyi {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Kurallı katalogdaki her birleştiriciyi tek satırlık anlambilim
özetiyle yazdırır. JSON çıktısı kararlı bir şema sunar:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

`--category` olmadan `count` her zaman 15'tir. `--category <C>`
ile `count`, o kategorinin öğe sayısıdır. Beş kategorinin toplamı
15 eder.

### `verum tactic explain <name>` {#verum-tactic-explain}

Tek bir birleştirici için tam belge: imza, anlambilim, örnek,
bu birleştiricinin katıldığı cebirsel yasalar (`lhs ≡ rhs`
gösterimi ve gerekçesiyle) ve belge üreticisi tarafından
kullanılan kararlı bir `doc_anchor`.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Bilinmeyen adlar sıfır olmayan çıkış kodu üretir:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

Yapılandırılmış bir liste olarak 12 kurallı cebirsel yasa. Bir
birleştirici girdisinden başvurulan her yasa bu envanterde yer
ALMALIDIR — katalog hem belge üreticisi hem de kanıt
sadeleştiricisi için tek gerçek kaynağıdır.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Standart kütüphane `mount` ağacı {#standard-library-mount-tree}

Verum standart kütüphanesi `core.proof.tactics` altında sekiz konuya
özgü modül sunar. Her modül, kurallı birleştiricileri alana özgü
adlarla saran `tactic` bildirimlerini dışa aktarır:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Genel bir `mount` tüm kütüphaneyi kapsama alır:

```verum
mount core.proof.tactics.*;
```

Sarılmış her taktik için temel birleştirici bu sayfada
belgelenmiştir; sarmalayıcıların kendileri için bkz.
**[Başvuru → taktikler](/tr/docs/reference/tactics)** altındaki
modül başına başvuru.

---

## Kendi birleştiricilerinizi oluşturma {#composing-your-own-combinators}

`tactic` ile bildirilen kullanıcı tanımlı taktikler birinci
sınıftır — diğer taktikleri argüman olarak alabilir ve katalogdaki
herhangi bir birleştiriciyi çağırabilirler:

```verum
// Alana özgü kısayol: önce ring, sonra linarith, sonra auto dene.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// auto'nun çöz-veya-başarısız-ol çeşitlemesi.
tactic auto_solve() {
    solve { auto }
}

// Çıkarılan en fazla iki argümanla bir yardımcı sav uygula.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Sadeleştirici, yürütmeden önce her taktik ifadesine 12 cebirsel
yasayı uygular; bu nedenle `algebra_try() ; skip` otomatik olarak
yalnızca `algebra_try()` biçimine çöker.

---

## CI kullanımı {#ci-usage}

Kataloğun biçimini sabitlemek standart CI kapısıdır:

```bash
# Araç zincirinin geri kalanını güncellemeden bir birleştirici
# ekleyen / kaldıran gelecekteki tüm commit'leri engelle.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Bu, sadeleştirici veya belgelendirme ardışık düzenleri buna uygun
biçimde güncellenmeden bir taktik yüzeyinin evrildiği bir hata
sınıfını yakalar.

---

## Zihinsel model özeti {#mental-model-summary}

- Bir **taktik**, tek bir kanıt adımı için küçük bir yönergedir.
- Bir **kanıt gövdesi**, açık hedef yığınını boşalana kadar yürüten
  bir taktik dizisidir.
- **Çekirdek** her adımı doğrular; çekirdek dışındaki taktikler
  yanlış teoremler inşa edemez.
- Bir **birleştirici** taktikleri birleştirir: sıralama, seçim,
  yineleme, odaklanma, ileri yönlü zincirleme.
- Verum, tümü `verum tactic` aracılığıyla sunulan 15 kurallı
  birleştirici ve 12 cebirsel yasa içerir.
- Katalog tek gerçek kaynağıdır — IDE / belgeler / sadeleştirici /
  CI hep buradan okur.

---

## Çapraz başvurular {#cross-references}

- **[Doğrulama → taktik DSL'i](/tr/docs/verification/tactic-dsl)** —
  özel taktik *yazmaya* yönelik yüzey sözdizimi ve makro düzeyi
  anlambilimi.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** —
  kanıt gövdesi dilbilgisi ve taktiklerin çekirdekle ilişkisi.
- **[Başvuru → taktikler](/tr/docs/reference/tactics)** —
  `core.proof.tactics.*` içindeki her `tactic` için tam taktik
  başına başvuru.
- **[Otomatik makale üreticisi](/tr/docs/tooling/auto-paper)** —
  biçimler arası kararlı köprüler için `doc_anchor` alanını kullanır.
- **[Kanıt taslağı oluşturma](/tr/docs/tooling/proof-drafting)** —
  bir hedefte takıldığınızda, öneri motoruna bir sonraki adımda
  hangi taktiğin uygulanacağını sorun.
- **[Kanıt onarımı](/tr/docs/tooling/proof-repair)** — çekirdek
  bir taktiği reddettiğinde, onarım motorundan sıralı yapılandırılmış
  düzeltmeler isteyin.
- **[LLM taktik protokolü](/tr/docs/tooling/llm-tactic)** —
  çekirdeğin güven sınırından ödün vermeden LLM'lerin taktik
  önermesine izin veren LCF tarzı fail-closed döngü.
- **[Artımlı önbellek](/tr/docs/tooling/incremental-cache)** —
  bir kanıt kabul edildikten sonra kapanım özeti önbelleğe alınır;
  böylece sonraki çalıştırmalar çekirdek yeniden denetimini atlar.

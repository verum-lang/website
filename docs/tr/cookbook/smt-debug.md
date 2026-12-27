---
title: Bir SMT hatasını ayıklama
description: "Çözücü yükümlülüğünüzü kanıtlayamadığında — tanı kılavuzu."
locale: "tr"
canonicalId: "cookbook/smt-debug"
canonicalSha256: "e33e37ca7dfff4a0"
slug: "/tr/docs/cookbook/smt-debug"
---

# SMT hatalarını ayıklama {#debugging-smt-failures}

Bir fonksiyona `@verify(formal)` eklediniz, derleyici çözücünün
son-koşulu (postcondition) kanıtlayamadığını söylüyor ve nedenini
bilmiyorsunuz. Bu sayfa bunun için bir başvuru kılavuzudur.

## Hızlı Başlangıç {#quick-start}

Başarısız olan bir karşı-örneği, SMT altında sorunsuz biçimde kanıtlanan
düzeltilmiş bir `@verify(formal)` son-koşulu (`result >= 0`) ile karşılaştırın:

```verum
@verify(formal)
fn safe_abs(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { -x } else { x }
}

fn main() {
    assert_eq(safe_abs(-17), 17);
    assert_eq(safe_abs(0), 0);
    assert_eq(safe_abs(9), 9);
    print(f"smt-debug ok: {safe_abs(-17)}");
}
```

### Dört durum {#the-four-states}

| Çözücünün yanıtı | Anlamı | Hamleniz |
|---|---|---|
| `unsat` | yükümlülük doğrudur | hiçbir şey — derleme devam eder |
| `sat` + karşı-örnek | **yanlış** — yükümlülük ihlal edilebilir | kodu düzeltin veya sözleşmeyi zayıflatın |
| `unknown` | zamanında karar veremedi / çok zor | yükümlülüğü kolaylaştırın |
| timeout | `solver_timeout_ms` içinde bitmedi | basitleştirin veya bütçeyi artırın |

### Karşı-örneği okuma {#read-the-counter-example}

`verum verify` kaynak satırına bağlı bir tanı yerine fonksiyon bazında
bir rapor yazdırır. Örneğin,
`fn abs_maybe(x: Int) -> Int where ensures result > 0 { x }` işlevini
doğrulamak şu çıktıyı üretir:

```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

Kaynak satırı veya imleç yoktur — karşı-örnek, `Counterexample:` altında
düz bir bağlama listesidir ve belirli bir çağrı noktasına bağlı bir değer
olmak zorunda değildir; çözücünün fonksiyonu sembolik olarak denetleyerek
bulduğu *en zayıf* ihlal edici girdidir. `push` tarzı bir yükümlülükte de
aynı biçimi okursunuz; `result`/`x` yerine `self` alanları ve itilen
değer yer alır.

Çoğunlukla karşı-örnek, göz önünde bulundurmadığınız bir sınır durumunu
(taşma, boş koleksiyon, NaN) ortaya çıkarır.

### Tanı bayrakları {#diagnostic-flags}

Kanıtlayıcıdan ne yaptığını adım adım anlatmasını isteyin:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/stack.vr
```

Her satır taktiği, karşılaştığı hedefi ve sonucu adlandırır; bir `apply`
ayrıca lemmanın nasıl örneklendiğini ve başarısızlık durumunda birleştirmenin
(unification) her iki tarafını da raporlar. Bu, dışarıdan aynı görünen
iki hatayı birbirinden ayırır: *zor* olan bir hedef ile yüklemi hiçbir zaman
yansıtılmadığı (reflect edilmediği) için *kısıtsız* kalan bir hedef.

Üretilen SMT-LIB sorgularını çevrimdışı inceleme amacıyla kaydetmek için
`verum verify --dump-smt <DIR>` ve tek bir sorguyu yeniden oynatmak için
`--check-smt-formula <FILE>` kullanın.

Her yükümlülüğün süresini ölçün:

```bash
$ verum analyze --refinement
 obligation                          routed      ms   result
 stack.push/postcond#1              formal                8   unsat
 stack.push/postcond#2              formal              340   unsat   ← slow
 stack.merge/postcond#3             formal               72   unsat
 stack.balance/postcond#1           portfolio  800   unknown  ← problem
```

### Kılavuz — "çözücü doğru bir yükümlülüğü kanıtlayamıyor" {#playbook-solver-can-t-prove-a-true-obligation}

#### 1. Gerçekten doğru mu? {#1-is-it-actually-true}

Açık ama vazgeçilmez bir adım. Elle izleyin; bir özellik testi yazın:

```verum
@property
fn push_grows_len(s: Stack<Int>, x: Int) {
    let before = s.len();
    let after = s.push(x).len();
    assert_eq(after, before + 1);
}
```

Özellik testi bir karşı-örnek bulursa, iddia yanlıştır.

#### 2. Eksik değişmez (invariant) {#2-missing-invariant}

Döngüler için: `invariant` tümceleri, çıkış koşuluyla birleştirildiğinde
son-koşulu gerektirmelidir. Yaygın eksikler:

- Döngü değişkeni sınırları (`0 <= i && i <= n`).
- Biriktirici değişmezleri (`sum == i * (i+1) / 2`).
- Yapısal değişmezler (`xs.iter().take(i).all(|x| pred(x))`).

Döngü sonrası durumu bir mantıksal tümel (conjunction) olarak yazın;
her bileşenin bir değişmezden açık destek alması gerekir.

#### 3. Eksik `decreases` {#3-missing-decreases}

Karmaşık döngüler için döngü sonlanması otomatik olarak kanıtlanmaz.
Açık bir `decreases measure;` tümcesi sağlayın.

#### 4. Niceleyici sorunu {#4-quantifier-trouble}

Sınırsız `forall x: Int. P(x)`, çözücüyü örneklemeler sentezlemeye zorlar.
Sınırlayın:

```verum
forall i in 0..n. P(i)               // sınırları var
forall x: Int where 0 <= x && x <= max. P(x)
```

#### 5. Doğrusal olmayan aritmetik {#5-nonlinear-arithmetic}

Farklı çözücü bağdaştırıcılarının doğrusal olmayan aritmetikteki gücü
değişir. Yetenek yönlendiricisi doğrusal olmayan hedefleri halihazırda
mevcut en güçlü bağdaştırıcıya yönlendirir; ancak bu yine de yeterli
değilse düzeyi yükseltin:

```verum
@verify(thorough) fn nonlinear_fn(...) -> ... { ... }
```

`@verify(thorough)`, biçimsel SMT portföyünün üzerine daha derin değişmez
sentezi ekler ve `@verify(reliable)` çözücü kararlarını birden fazla
bağdaştırıcı arasında çapraz denetler. Aksi durumda akıl yürütmeyi
doğrusallaştıran lemmalar sağlayın.

#### 6. Yardımcı fonksiyon hiçbir zaman yansıtılmamış {#6-the-helper-never-reflected}

Yüklem bir yardımcı fonksiyonu çağırıyorsa, o yardımcının yansıtma
(reflection) koşullarını sağlaması gerekir (saf, tek ifade, parametreli).
Aksi halde çözücü onu açamadığı yorumlanmamış bir fonksiyon olarak görür —
ve hedef zor olmaktan ziyade kısıtsız kalır. Yansıtma uyarıları başarısız
olan yaprak fonksiyonu adlandırır.

Bkz. [Mantık fonksiyonları](/tr/docs/cookbook/logic-functions).

#### 7. Tek bir fonksiyonda çok fazla yükümlülük {#7-too-many-obligations-in-one-function}

Fonksiyonu bölün. Her yükümlülük bağımsız olarak çözülür; daha küçük
hedefler daha kolaydır.

### Kılavuz — "çözücü zaman aşımına uğruyor" {#playbook-solver-times-out}

1. **Bütçeyi artırın** (bunun bir üst sınır sorunu olup olmadığını görmek
   için geçici olarak):

   ```toml
   [verify]
   solver_timeout_ms = 30_000
   ```

2. **Gövdeyi basitleştirin**. Ara hesaplamaları kendi sözleşmelerine sahip
   yardımcı fonksiyonlara çıkarın. Bileşik son-koşulları bölün.

3. **Stratejiyi yükseltin**:

   ```verum
   @verify(thorough)    // biçimsel SMT portföyü + tam değişmez denetimi
   @verify(reliable)    // birden fazla bağdaştırıcı arasında çapraz çözücü uzlaşması
   @verify(certified)   // kanıt çekirdeği tarafından yeniden denetlenen kanıt sertifikası
   ```

   Yetenek yönlendiricisi doğrusal olmayan / metin / sonlu-model-bulma
   hedeflerini mevcut en güçlü bağdaştırıcıya ve LIA / bit vektörü / dizi
   hedeflerini en ucuz olanına zaten yönlendirir; bu yüzden bir arka ucu
   sabitlemeniz gerekmez — doğru kaldıraç stratejiyi yükseltmektir.

4. **Tümevarımsal ipuçları sağlayın**:

   ```verum
   // Bir lemmayı ayrı kanıtlayın; ana kanıtın içinde kullanın.
   lemma helper_monotonic(a: Int, b: Int)
       requires a <= b
       ensures f(a) <= f(b)
   { by induction a { ... } }
   ```

5. **Aramayı budamak için `assume` ifadesini yalnızca son çare bir `unsafe`
   ön kabulü olarak kullanın** (mümkün olduğunda her zaman kanıtlanmış bir
   `lemma` veya denetlenen `assert(...)` tercih edin — yanlış bir `assume`
   çalışma zamanında tanımsız davranıştır):

   ```verum
   mount core.intrinsics.control.assume;

   if !likely_to_help { return result; }
   // SAFETY: çağıran değişmezi burada `condition_that_holds` koşulunu güvence altına alır.
   unsafe { assume(condition_that_holds); }
   // ... fonksiyonun geri kalanı ...
   ```

### Kılavuz — "karşı-örnek tuhaf" {#playbook-counter-example-is-weird}

"Tuhaf" genellikle şu anlamlardan birine gelir:

- **Tamsayı taşması**: `Int` 64 bittir; karşı-örnek `Int.MAX` yakını
  değerler içerebilir. Açık sınırlar ekleyin.
- **NaN / sonsuzluk**: Kayan noktalı sayılar her şeyle `!=` olan NaN'a
  izin verir. `is_finite()` koruması kullanın.
- **Boş koleksiyon**: sıfır uzunluk birçok değişmezi bozar. Bir
  `self.len() > 0` iyileştirmesi ekleyin veya boş durumu ele alın.
- **Hayalet (ghost) alan**: değeri kısıtlanmamış bir alan. Onu
  gözlemlenebilir duruma bağlayan bir değişmez ekleyin.

### Kılavuz — "çözücü anlaşmazlığı" {#playbook-solver-disagreement}

`@verify(reliable)` ile birden fazla çözücü bağdaştırıcısı aynı yükümlülüğü
denetler ve uzlaşmalıdır. İkisi çelişen kararlar döndürürse, bu kodunuzdaki
bir kusurdan ziyade olası bir çözücü hatasıdır. Eylem:

1. **Ham sorguları ve protokol izini inceleyin**: `verum verify --dump-smt <DIR>`
   ve `verum verify --solver-protocol` kullanın.
2. **Zaman aşımlarını kontrol edin** — bazen kaynak sınırları altında
   `unknown`, bağdaştırıcılar arasında farklı biçimde yüzeye çıkar.
3. **En küçük yineleyici örnekle bir hata bildirin** — hem Verum'a hem de
   yukarı akış çözücü bakımcısına.

### Genel ipuçları {#general-tips}

- **Küçük başlayın**: proje geneline `@verify(formal)` eklemeden önce
  kısa bir fonksiyonu eksiksiz doğrulayın.
- **Artımlı kanıtlama**: alt iddiaları, ana teoremin `apply` edebileceği
  adlandırılmış `lemma`lar olarak kanıtlayın.
- **Önbellek farkındalığı**: yalnızca gövdeyi düzenlerseniz ve çözücü
  aniden şikayet ederse `verum smt-stats --reset` komutunu deneyin.
- **Hata ayıklama bilgisini yazdırın**: taktik arama izleri için
  `VERUM_TRACE_PROOFS=1 verum verify <file>`, her çözücü komutunu ve
  yanıtını (`[→]` / `[←]`) stderr üzerinde günlüğe kaydetmek için
  `verum verify --solver-protocol <file>` ya da tek bir işlevdeki her
  sözleşme tümceciğinin süresini ölçmek için
  `verum verify --profile-obligation --function <name> <file>` çalıştırın.

### Ayrıca bkz. {#see-also}

- **[Doğrulama → SMT yönlendirmesi](/tr/docs/verification/smt-routing)** —
  hangi çözücünün neyi ele aldığı.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — SMT yeterli
  olmadığında kanıt yazma.
- **[Mimari → doğrulama hattı](/tr/docs/architecture/verification-pipeline)**
  — SMT doğrulama alt sisteminin iç mimarisi.

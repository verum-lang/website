---
sidebar_position: 8
title: Karşı Örnekler
description: "Verum belgeleri: Karşı Örnekler."
locale: "tr"
canonicalId: "verification/counterexamples"
canonicalSha256: "1a6ee1f7b5cc4d6c"
slug: "/tr/docs/verification/counterexamples"
---

# Karşı Örnekler {#counterexamples}

> Çözücü bir yükümlülüğü kanıtlayamadığında, olumsuzlanmış hedef
> üzerinde `sat` döndürür — iddiayı ihlal eden somut bir değer
> ataması. Verum bu ham modelleri kullanıcının kodundaki gerçek
> değerleri işaret eden **eyleme geçirilebilir karşı örneklere**
> dönüştürür.

Karşı örnekler, kanıt sistemindeki kayıtlı bir girdiyle başarısız
olan teste karşılık gelir. Bir karşı örneğin içinde neler olduğunu,
nasıl çıkarıldığını ve nasıl küçültüldüğünü anlamak; hızlı bir
düzeltme ile sabahınızı ham çözücü model dökümlerine gözlerinizi
kısarak bakmakla geçirmeniz arasındaki farkı yaratır.

---

## Hızlı başlangıç {#quick-start}

`ensures result >= 0` için hiçbir karşı örnek bulunmadığını göstermek üzere
toplam, negatif olmayan bir fark işlevini (`non_negative_diff`) `@verify(formal)`
ile doğrulayın:

```verum
@verify(formal)
fn non_negative_diff(a: Int, b: Int) -> Int
    where ensures result >= 0
{
    if a >= b { a - b } else { b - a }
}

fn main() {
    assert_eq(non_negative_diff(10, 3), 7);
    assert_eq(non_negative_diff(3, 10), 7);
    assert_eq(non_negative_diff(5, 5), 0);
    print(f"counterexamples ok: diff={non_negative_diff(3, 10)}");
}
```

## 1. Karşı örnek ne zaman üretilir {#1-when-a-counterexample-is-emitted}

| Strateji | Başarısızlık durumunda çözücü karşı örneği üretir mi? |
|---|---|
| `runtime` | Hayır — çalışma zamanı iddiaları yürütme sırasında ihlal eden değerle panikler. |
| `static` | SMT modeli yok — çözücü çağrılmadan sözdizimsel/veri akışı tanılamaları bildirilir. |
| `fast` / `complexity_typed` / `formal` | Evet — çözücü olumsuzlanmış hedefte `sat` döndürdüğünde `verum verify` çıkarılan karşı örneği bildirir. |
| `proof` | Bir taktik SMT'ye devretmedikçe SMT modeli yok; taktik hataları başarısız olan taktiği ve kalan hedefi bildirir. |
| `thorough` / `reliable` / `certified` | Evet — `sat` durumunda çıkarılan karşı örneği bildirir (ve herhangi bir çapraz doğrulama uyuşmazlığını işaretler). |
| `coherent_static` / `coherent_runtime` / `coherent` | SMT tarafından düşürülen α-yükümlülüklerinde evet; ε-izleyici / tutarlılık hataları kendi tutarlılık tanılamasını bildirir. |
| `synthesize` | Karşı örnek modeli yok; sentez hiçbir aday gövdenin belirtimi sağlamadığını bildirir. |

`unknown` döndüren yükümlülükler (çözücü zaman aşımına uğradı veya
kaynak sınırına çarptı) karşı örnek ÜRETMEZ — çözücü karar veremedi,
dolayısıyla ihlal eden bir örnek oluşturulmadı. `unknown` sonucu,
onu `sat` sonucundan ayırt eden bir tanılama ile ayrıca bildirilir.

---

## 2. Bir karşı örneğin anatomisi {#2-anatomy-of-a-counterexample}

`verum verify` yanlışlanabilir bir sözleşme veya güvenlik
yükümlülüğüyle karşılaştığında, çıkarılan modeli
`CounterExample::format_with_suggestions` aracılığıyla işler:

```text
Counterexample:
  b = 0

Violates: divisor is non-zero (division by zero)

Suggestions:
  • Add precondition: requires b != 0
```

İşlenen her karşı örnek en fazla üç blok içerir:

1. **Değişken atamaları** (`Counterexample:`) — çözücü modelinden
   çıkarılan sıralı `name = value` çiftleri (ihlal edilen yükümlülük
   yalnızca sabitler içerdiğinde atlanır).
2. **İhlal edilen kısıt** (`Violates:`) — modelin yanlışladığı
   yükümlülük metni.
3. **Öneriler** (`Suggestions:`) — ihlal edilen kısıttan ve atamalardan
   türetilen isteğe bağlı yalın dil düzeltmeleri.

---

## 3. CLI ve JSON raporlaması {#3-cli-and-json-reporting}

`verum verify` başarısızlık durumunda karşı örnekleri doğrudan uçbirim
raporuna yazdırır (`105` çıkış koduyla sonlanır). Aynı sonuçları CI
panoları veya düzenleyici tümleştirmeleri için makine tarafından
okunabilir JSON biçiminde yakalamak üzere bir dosyayı doğrularken
`--export <PATH>` geçirin:

```bash
verum verify src/arith.vr --function quotient --export report.json
```

`results[]` içindeki başarısız her girdi, işlenen modeli `counterexample`
metin alanında taşır:

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

Bir `inconclusive` veya `timeout` girdisi karşı örnek taşımaz çünkü
çözücü yanlışlayan bir model üretmemiştir. Tam `--export` rapor şeması
için [CLI iş akışı](./cli-workflow.md) sayfasına bakın.

Rust kütüphanesi katmanında (`verum_smt::counterexample`), çağıranlar
yapılandırılmış alanları doğrudan `CounterExample` üzerinde
(`assignments: Map<Text, CounterExampleValue>`, `description: Text`,
`violated_constraint: Text`) inceleyebilir ve çalışma zamanı güvenliği
ihlallerini `FailureCategory::meta()` ile sınıflandırabilir.

---

## 4. Çıkarma boru hattı {#4-extraction-pipeline}

Bir karşı örnek `verum_smt::counterexample` içinde beş aşamada
oluşturulur.

### 4.1 Model çıkarma ve adlandırma {#4-1-model-extraction-and-naming}

SMT katmanı `sat` döndürdüğünde, `CounterExampleExtractor::new`
çözücünün modelini alır ve `extract(var_names, constraint)` modeli bir
kez dolaşarak bildirim adı istenen değişkenlerden biriyle eşleşen
sabitleri tutar ve her yorumu bir `CounterExampleValue` (`Int`, `Bool`,
`Float`, `Text`, `Array`, `Record` veya `Unknown`) değerine dönüştürür.

Çıkarma ve adlandırma iki ayrı geçiş değil AYNI geçiştir:
`extract_value` bir sabiti modelin bildirimlerinde VERUM ADIYLA bulur,
dolayısıyla geri çevrilecek ayrı bir ham aşama yoktur.

Gerçekleme: `verum_smt::counterexample::CounterExampleExtractor`
— önce `new(&model)`, ardından `extract(&var_names, constraint)`.

### 4.2 Açıklama biçimlendirme {#4-2-description-formatting}

`CounterExample::new`, `description` alanını atamalardan ve ihlal
edilen kısıttan türetir: boş bir atama eşlemi
`Constraint '<c>' is always false` üretir, aksi durumda açıklama
kısıtla birlikte sıralı düzende `name = value` çiftlerini listeler.

Bu, hedefin soyut bir yorumlaması değil, model üzerinde bir
biçimlendirme adımıdır.

Gerçekleme: `CounterExample::new` (özel `generate_description`
yöntemi); kullanıcı için `CounterExample::format_with_suggestions`
tarafından işlenir.

### 4.3 Küçültme {#4-3-minimization}

Verum küçültmeyi iki aşamada uygular — biri saf, biri çözücü destekli:

**Aşama 1: sözdizimsel küçültme** (her zaman uygulanır). Değişken adı
ihlal edilen kısıt dizgisinde geçmeyen her atamayı düşüren saf,
geri çağırmasız geçiş (`CounterExample::minimize_syntactic`). SMT
çözücüleri sıklıkla kullanıcının hiç yazmadığı yardımcı yüklem sabitleri
bildirir; sözdizimsel geçiş bunları temizleyerek karşı örneğin yalnızca
ihlalin gerçekten bağlı olduğu değişkenlerden söz etmesini sağlar.

Sözcük sınırı eşleşmesi: `x` yalnızca kısıt içinde `x` tam bir
tanıtıcı belirteci olarak geçtiğinde tutulur — `xyz` içindeki alt
dizgi eşleşmesi SAYILMAZ. Bu, budayıcıyı yanlış negatiflere karşı
tutucu kılar (yanlış pozitifler ucuzdur — kullanılmayan bir değişkeni
tutarız; yanlış negatifler hatadır — ilgili bir değişkeni gizlemiş
oluruz).

**Aşama 2: delta-hata ayıklama küçültmesi**
(`CounterExampleAnalyzer::minimize` üzerinden erişilen
`CounterExampleMinimizer::minimize`). Çağıran tarafından sağlanan bir
`is_failing` yüklemini alır ve atamaları tek tek düşürerek, bir
değişkeni yalnızca çıkarılması yükümlülüğün başarısız olmasını
durdurduğunda tutar. Yeniden çözmenin gerçekleştiği yer bu yüklemdir,
dolayısıyla hem maliyet hem de sorgu başına zaman aşımı
`CounterExampleMinimizer`'ın kendisine değil çağırana aittir.

Boru hattı bileşimi: `extract → minimize_syntactic → minimize`.
Sözdizimsel geçiş, delta-hata ayıklama geçişi için girdi alanını
daraltır; yüklem sağlamayan bir çağıran yalnızca sözdizimsel geçişi
çalıştırır (yeniden çözme maliyeti yoktur).

Azaltmalar ATAMA başınadır (bir değişkeni düşür ve yeniden test et).
Bir değişken içinde değer daraltma — bir tam sayıyı sıfıra doğru ikili
aramayla küçültme, bir `List<T>` yapısını öğe öğe daraltma —
gerçeklenmemiştir ve küçültücü geçişi üzerinde ayrı bir yerleşik
zaman aşımı da yoktur.

### 4.4 Öneriler {#4-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` KISIT METNİNİ ve atamaları okur ve yalın dilde tavsiye
üretir. Bugün sahip olduğu kurallar:

- tanığının ihlal ettiği bir sayısal karşılaştırma — kısıttan alınan
  değişken ve sınırı adlandırarak "Ön koşul ekle: `x > 0` gerektir";
- `/` içeren bir kısıt — sıfıra bölme için denetle;
- `length` veya `size` sözcüklerinden söz eden bir kısıt — indislerin
  sınırlar içinde olduğunu doğrula;
- aksi durumda tek bir geri dönüş: "Bu durumu dışlamak için daha
  güçlü ön koşullar ekle".

Çıktı, `CounterExample::format_with_suggestions` tarafından işlenir.

Kural tabanı bir eklenti yüzeyi değil ve AST güdümlü de değildir;
kısıt dizgisi üzerinde sabit bir `if`-zinciridir, genişletilecek bir
kural modülü yoktur.

### 4.5 Başarısızlık kategorisi sınıflandırması {#4-5-failure-category-classification}

Her karşı örnek, çalışma zamanı güvenliği başarısızlık kipini
sınıflandıran yapılandırılmış bir `FailureCategory` etiketi taşır.
Kategori; IDE hızlı düzeltme dağıtımını, telemetri sayaçlarını ve
belge bağlantılarını yönlendirir — tüketiciler, insan tarafından
okunabilir çelişki dizgisini ayrıştırmak yerine kategoriye göre
dallanır.

Taksonomi **kapalıdır** (altı etiket; eklemeler dil sürümü olaylarıdır)
ve sınıflandırıcı bayrakları aracılığıyla üç dikey eksene ayrılır.
Tam tablo:

| Kategori              | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

İki kesişen değişmez, `verum_smt::counterexample` içindeki
`meta_pin_failure_category_round_trip_and_partitions` kayma testiyle
sabitlenmiştir ve birbirinden ayrılırlarsa test hatası olarak yüzeye
çıkar:

* **Aritmetik ⊕ bellek** — bir kategori aritmetiktir, bellektir ya da
  hiçbiridir (tümünü yakalayan), asla ikisi birden değildir. Gelecekteki
  melez bir kategorinin (ör. "işaretçi aritmetiği taşması") açık bir
  yeniden sınıflandırmayı zorlaması için sabitlenmiştir.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — tam eşitlik. Adlandırılmış
  her kategorinin IDE'nin sunabileceği yapılandırılmış bir koruması
  vardır (`DivisionByZero` için `x != 0`, `IndexOutOfBounds` için
  sınır denetimi vb.); yalnızca tümünü yakalayan `Other` kategorisinde
  bu yoktur. Hızlı düzeltme kalıbı olmayan yeni bir adlandırılmış kategori
  eklenmesi burada ortaya çıkar.

Her varyant, JSON kablosu ve insan okuyucuya yönelik yayıcının paylaştığı
bir `display_name` alanı taşır (ör. `"Division by Zero"`,
`"Index Out of Bounds"`) — insan tarafından okunabilir kategori etiketi
için tek doğruluk kaynağıdır. Daha önce altı görüntüleme dizgisini
satır içinde sabit kodlayan eski `Display` gerçeklemesi artık
`FailureCategory::meta()` tablosundan okuyan tek bir satıra iner.

Kategori, JSON kablosunda varyant başına bayrak kümesinin yanında
`category` alanı olarak sunulur:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

"Yalnızca bellek güvenliği hatalarını göster" süzgeci sunmak isteyen
IDE eklentileri veya aritmetik alan gerilemelerini ayrı saymak isteyen
bir CI panosu, varyant adlarını sıralamak yerine sınıflandırıcı
bayraklarına göre dallanır. Yeni kategoriler, `core_metadata` tarzı
olgu-paketi tablolarında önceden kararlaştırılmış sınıflandırıcı bayrak
yanıtlarıyla gelir; bu da tüketicilerin hiçbir zaman "bilinmeyen
kategori" geri dönüş yollarını ele almasına gerek olmadığı anlamına
gelir — çalışma zamanının yaydığı her `FailureCategory` değerinin
eksiksiz bir olgu paketi vardır.

---

## 5. Nicelenmiş yükümlülükler için karşı örnekler {#5-counterexamples-for-quantified-obligations}

Evrensel iddialar (`forall x in domain. P(x)`) özel özen gerektirir.
Çözücü `P`'yi yanlışlayan tek bir `x` döndürür; karşı örnek
çerçevesi bunu açar:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Varoluşsal iddialar (`exists x. P(x)`), kullanılan arama derinliğiyle
birlikte "arama derinliği içinde tanık bulunamadı" bildirir; iddia
bu derinliğin ötesinde hâlâ doğru olabilir — rapor bunu açıkça
belirtir.

---

## 6. Karşı örnekler ve çerçeve aksiyomları {#6-counterexamples-and-framework-axioms}

Kanıt bir `@framework(id, "citation")` aksiyomu kullanıyorsa ve kanıt
başarısız olursa, tanılama çerçeve bağımlılığını listeler:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan.aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Bu, kullanıcının "Bir adımı kaçırıyorum" ile "Yanlış aksiyoma atıf
yaptım" durumlarını ayırt etmesine yardımcı olur.

Bkz. [Çerçeve aksiyomları](./framework-axioms.md).

---

## 7. Çözücü `unknown` döndürdüğünde {#7-when-the-solver-returns-unknown}

Bir karşı örnek değildir: çözücü karar veremedi. Tipik nedenler ve
tanılamalar:

| Neden                              | Azaltma / Çözüm                                                   |
|------------------------------------|-------------------------------------------------------------------|
| Zaman aşımı                        | `--timeout 120` (veya `Thorough` stratejisi).                     |
| Doğrusal olmayan aritmetik patlaması | `--solver portfolio` veya `--mode thorough` kipine geçin; ya da elle ayrıştırın. |
| Sınırsız niceleyici örneklemesi    | Niceleyici alanını sınırlayın (`forall i in 0..n`), otomatik kalıp çıkarımının yorumlanmamış başlıklar üretmesi için ifadeleri saf yansıtılan yardımcı işlevlere sarın veya `have` adımlarıyla elle ayrıştırın. |
| Yüklem hiç yansıtılmadı            | Yansıtma uyarılarını denetleyin — atlanan bir girdi yaprağı adlandırır. |
| Zor bir sınırda kuram birleşimi    | Her iki arka ucu yarıştırmak için `Certified` stratejisini kullanın. |

`unknown` için tanılama, bir karşı örnekten ayrıdır — iddianın yanlış
olduğunu İLERİ SÜRMEZ, yalnızca çözücünün her iki yönde de sonuca
varamadığını belirtir.

---

## 8. Etkileşimli karşı örnek incelemesi {#8-interactive-counterexample-exploration}

`verum verify --interactive` projeyi tarar, doğrulama sorunları olan
dosyaları listeler ve bunlar üzerinde küçük bir istem sunar:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Dolayısıyla döngü, daha uzun bir bütçeyle DOSYA başına yeniden doğrulama
ve bir taktik anımsatıcısı biçimindedir. Bir karşı örnek üzerinde
yükümlülük başına etkileşimli alt komutlar (`show failed`, `explain <n>`,
`reduce <var>`, `trace`) gerçeklenmemiştir.

Gerçekleme: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Karşı örnekler NE DEĞİLDİR {#9-what-counterexamples-are-not}

- **Test değildir.** İşlevi karşı örnek değeri üzerinde çalıştırmak
  çökebilir veya çökmeyebilir; karşı örnek, ille de bir çalışma zamanı
  çökmesi değil, *belirtimin* mantıksal bir karşı örneğidir.
- **Minimal olduğu garanti edilmez.** Sözdizimsel küçültme yalnızca
  başvurulmayan değişkenleri düşürür ve atama başına delta-hata
  ayıklama tekil skaler veya liste değerlerini sıfıra doğru küçültmez
  (yeniden çözme çağıranın `--timeout` ayarına tabidir). Büyük
  yükümlülükler için bildirilen değerler hâlâ indirgenebilir durumda
  olabilir.
- **Diğer tüm `x`'ler için `P(x)`'in kanıtı değildir.** Bir karşı örnek
  `¬∀ P`'yi, yani tek bir yanlışlayıcının var olduğunu kanıtlar.
  "Neredeyse tüm girdiler yanlışlar" DEMEZ.
- **Çözücü sürümleri arasında kararlı değildir.** Farklı çözücü
  bağdaştırıcıları aynı yanlışlanabilir (`sat`) sorgu için farklı
  modeller seçebilir; bildirilen karşı örnek, portföy yarışında ilk
  gelen örnektir.

---

## 10. Uzantılar {#10-extensions}

- **AST düzeyinde delta-hata ayıklama**: çelişkiyi yalıtmak için
  yalnızca girdileri değil, programın kendisini küçültme.
- **Karşı örnek farkı alma**: bir kanıt başarısız olmaya başladığında,
  yeni karşı örneği bilinen son iyi karşı örnekle karşılaştırma.
- **Karşı örnek yeniden oynatma**: karşı örneği bir özellik-testi
  tohumu olarak ele alma; somut makineyi çalıştırmak için `verum run`
  içine besleme.
- **Niceleyici ağırlıklı hedefler için karşı örnekler**: "exists x"
  hatalarının yapay bir Skolem sabiti yerine niceleyici sınırını
  adlandırması için geliştirilmiş Skolemleştirme raporlaması.
- **IDE tümleştirmesi**: VS Code içinde satır içi üzerine gelme
  ipuçları olarak karşı örnekler (bkz. [LSP](../tooling/lsp.md)).

---

## Ayrıca bkz. {#see-also}

- [SMT yönlendirmesi](./smt-routing.md) — `sat` hükmünü hangi arka ucun ürettiği.
- [Kanıtlar](./proofs.md) — bir kanıt yazdığınızda bunun yerine başarısız
  olan taktik ve kalan hedef gösterilir.
- [Başarım ayarlama](./performance.md) — doğrulamanın profilinin nasıl
  çıkarılacağı ve nasıl hızlandırılacağı.
- [CLI iş akışı](./cli-workflow.md) — bağlam içinde karşı örnek bayrakları.

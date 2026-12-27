---
sidebar_position: 5
title: "Bilgi Sistemleri Doğrulama Profili"
description: "Kuramları, varsayımları ve doğrulama kanıtlarını yöneten Noesis ve diğer sistemler için yeniden üretilebilir bir kanıt terimi profili ve açık bir entegrasyon sözleşmesi."
locale: "tr"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/tr/docs/verification/knowledge-systems"
---

# Bilgi Sistemleri Doğrulama Profili {#knowledge-system-verification-profile}

Bir bilgi sistemi, Boole türünde bir "doğrulandı" alanından daha fazlasına
ihtiyaç duyar. Neyin denetlendiğini, hangi varsayımlar altında, hangi mekanizmayla
ve bu denetimin tamamlanıp tamamlanmadığını saklamalıdır. Bu sayfa, dar ve
yeniden üretilebilir bir Verum profili ile bunu Noesis'te kullanmaya yönelik
arayüz gereksinimlerini tanımlar. Taşınabilir yerel denetleyici ve kapsamlı
kaynak ayrıntılandırıcısı kullanılabilir durumdadır. Noesis bunları sınırlı
işçiler aracılığıyla entegre eder; saklanan başarı bayrakları hiçbir zaman
kesin yapay olgunun kanıt yeniden oynatmasının yerini almaz.

## Hızlı başlangıç {#quick-start}

Kapalı bir kanıt terimi ifadesi doğrulanırken döndürülen yapılandırılmış `Accepted` / `Rejected` raporunu modelleyin:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## En küçük kanıt terimi profili {#the-minimal-proof-term-profile}

Girdi, `term` ve `claimed_type` içeren kapalı bir `.vproof` JSON sertifikasıdır.
Yetki mercii, `verum check-proof` tarafından sunulan
`verum_proof::proof_checker::Certificate::verify` (`verum_kernel` tarafından
yeniden dışa aktarılır) işlevidir. Kalkülüsü bağımlı işlevleri, bağımlı çiftleri
ve tam tabanlı özdeşlik tümevarımına sahip özdeşlik türlerini içerir. Keyfi bir
aksiyom veya çözücü-tanık kurucusu yoktur.

Kanıt terimi düzeyinde, desteklenen varsayımlar koşullu bir teoremdeki açık
Π bağlayıcıları olabilir. Desteklenmeyen bir temel veya inşa, farklı bir
bildirilmiş denetleyici profili gerektirir; bir temel etiketi bu profilin
çıkarım kurallarını genişletemez.

### Kesin Verum kaynak profili {#exact-verum-source-profile}

`verum_source_proof`, üretim FastParser'ını ve açık bir mantıksal yorumu,
`verum-source-pi-id/1` profilini kullanır. Yerel de Bruijn terimlerine indirmeden
önce kararlı kimliklere sahip sıralı, türlenmiş bir bağlayıcı bağlamını korur.
Türler, değerler, açık öncüller ve evren adları ayrı kalır. Kapalı ifade **tüm**
parametreleri içerir: `Π(h : P). P` ifadesini kabul etmek, `h` olmadan `P`
ifadesini kanıtlamaz.

Aktarım, `profile`, `source` (gerçek Verum UTF-8 metni) ve `declaration`
(seçilen üst-düzey bildirim) içeren katı bir JSON zarfıdır. Bu ikinci bir
teorem dili değil, bir kaynak taşıyıcısıdır. Küçük bir örnek:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

Bu **mantıksal profilde** işlev türleri tümel bağımlı işlevleri gösterir.
Bu, keyfi çalıştırılabilir işlevlerin sonlanmasını veya sözleşmelerini
sertifikalamaz. Desteklenen parça; açık türleri/evrenleri, bağımlı işlev
ailelerini, yalnızca-meta düzey-2 bağımlı yasa hipotezlerini
(`fn<i: meta X>() -> E(...)`, sahte bir çalışma zamanı argümanı olmadan doğrudan
açık terim uygulaması `law(j)` ile örneklenir ve `forall i: X. ...` ile aynı
bağımlı çarpıma ayrıntılandırılır), uygulamayı, eşitlik/özdeşlik türlerini ve
desteklenen kanıt kurucularını içerir. Örneğin:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Bilinmeyen adlar reddedilir; içe aktarmalar ve ilgisiz üst-düzey aksiyomlar
seçilen teoremin bağlamına sessizce kabul edilmez. Kütüphane içe aktarmaları,
yan etkiler, özyinelemeli tanımlar ve desteklenmeyen sözdizimi kendi denetlenmiş
uzantılarına ihtiyaç duyar.

### Eşitlik aktarımı ve kapsamlı taktikler {#equality-transport-and-scoped-tactics}

Profil `intro`, `rewrite`, özdeşlik `cases` ve `induction`, `exact`,
`assumption`, `reflexivity` ve `;` ile sıralı bileşimi destekler. Başarılı
her kanıt, hem ikame hem de değerlendirmeyle normalleştirme (NbE) tarafından
denetlenen sıradan bir yerel sertifika üretir. Örneğin, iki indeksin eşitliği,
bir değeri bağımlı bir ailedeki karşılık gelen türler arasında aktarır:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` hedefteki `h` sol uç noktasının geçtiği yerleri sağ uç noktasıyla
değiştirir; `rewrite < h` bu yönü tersine çevirir. Eşleştirme, tanımlayıcı
metni yerine bağlayıcı kimliklerini içeren kapsamlı terim yapısını kullanır.
`intro(name)` bir bağımlı işlev bağlayıcısı ekler; `intro(x, y)` iki tane
ekler. Adsız bir `intro`, `assumption` tarafından kullanılabilen bir anonim
bağlayıcı oluşturur. İç içe diziler bu kapsamı korur. Bir kanıt kalan hedefini
kapatmalıdır; tamamlanmamış diziler ve tamamlanmış bir kanıttan sonraki
taktikler reddedilir.

Niceleyici ek açıklamaları, bağımlı aileler ve özdeşlik türleri dahil olmak
üzere düzenli tür ayrıştırıcısını paylaşır. Bu, bir kanıtın doğrudan nicelenmiş
ifadesinden bir eşitlik hipotezi sunmasını sağlar:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Türü nitelikli bir ad içerdiğinde bağlamayı parantez içine alın: bu parantezlerin
dışında ilk nokta ek açıklamayı sonlandırır ve nicelenmiş gövdeyi başlatır.
Sınırlandırılmış tür argümanlarının içindeki noktalar nitelikli adlarının bir
parçası olarak kalır.

Yeniden yazma bir tür ailesi inşa eder ve kanıtı yerel özdeşlik eleyicisi
aracılığıyla aktarır. Ters yollar bir simetri aksiyomu olmadan aynı kural
kullanılarak türetilir. İnşa edilen ailenin kendisi de iyi türlenmiş olmalıdır:
bir indeksi değiştirmek, özgün indekse bağımlı yerel bir değeri sessizce
yeniden türleyemez. Hipotezleri `at` ile yeniden yazmak ve dönüştürme yoluyla
örtük eşleştirme bu profilin dışındadır. Nihai çekirdek denetimleri hala
tanımsal eşitliği kullanır.

### Kanıta bağımlı özdeşlik tümevarımı {#proof-dependent-identity-induction}

Bir eşitlik kanıtı, kanıtlanmakta olan özellikte geçebilir. Bir `path: Path<a>(x, y)`
yolu için tabanlı özdeşlik tümevarımı, hem `y` uç noktasına hem de yolun kendisine
bağlı bir aileyi denetler. Taban noktasındaki kanıt, yansımayla birlikte her uç
noktaya ve yola genişler:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` bu mantıksal profilde `Path<a>(x, x)` yansıma kanıtını
inşa eder. Hiçbir varsayım eklemez. `induction path`, yolu ve sağ uç noktasını
hedeften soyutlar ve kalan yükümlülüğü yansımalı duruma indirger. Burada
`exact(base)` bu kanıtı sağlar. Özdeşlik kanıtları için `cases path` eşdeğerdir;
her ikisi de `intro` ve desteklenen diğer taktiklerle birleşir. Aynı kural
farklı açık evrenlerdeki aileleri destekler.

Yerel sertifika `IdElim(motive, base, path)` içerir. Güdüsü
`Π(y : A). Π(p : Id(A, x, y)). Type(v)` türündedir, tabanı `motive(x, Refl(x))`
türündedir ve sonucu `motive(y, path)` türündedir. Yalnızca yol yansımaya
indirgendiğinde tabana hesaplanır. Sadece eşit uç noktalara sahip olmak nötr bir
kanıtı yansımalı yapmaz ve kural bir eşitliğin tüm kanıtlarının çakıştığını
iddia etmez. Mevcut `J` sertifika kurucusu uç noktaya bağımlı aktarım
semantiğini korur.

### Bağımlı yerel hipotezler {#dependent-local-hypotheses}

Özdeşlik tümevarımı, bu hipotezlere bağımlı diğer yereller dahil olmak üzere
türleri uç noktaya veya eşitlik kanıtına bağımlı yerel hipotezleri otomatik
olarak genelleştirir. Bu, bağımlı bir değer parametre listesinde yoldan önce
gelse bile bildirim parametreleri ve `intro` ile eklenen yereller için çalışır:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Tümevarım güdüsü her uç noktada `value` değerini niceler. Yansımalı dalda
`value`, `p(x)` türündedir; bu nedenle `exact(value)` o dalı tamamlar. Üretilen
sertifika dal değerini bir lambda ile soyutlar, özdeşlik tümevarımını
gerçekleştirir ve ortaya çıkan işlevi özgün `value: p(y)` değerine uygular.
Teorem tüm özgün parametrelerini ve varsayımlarını korur; mevcut hiçbir değer
farklı bir türe dönüştürülmez.

Genelleştirme bağımlılık sırasını, sözcüksel gölgelemeyi ve açık evren
parametrelerini korur. Ayrıca türleri eşitlik kanıtının kendisinden söz eden
hipotezleri de işler ve ileri özdeşlik tümevarımlarıyla birleşir. Yerel adlar
yeniden eklenen dal değerlerine atıfta bulunur. Uç nokta ve yol parametrelerinin
kendileri özgün türleriyle kullanılabilir kalır; bir dal teriminde yansımalı uç
nokta ve kanıtı ifade ederken `x` ve `@builtin_refl(x)` kullanın.

Yolun taşıyıcısı, sabit kökeni ve gerektirdikleri parametreler sabit kalır.
Hedef soyutlaması kapsamlı yapısal eşleştirme kullanır ve keyfi bir uç nokta
ve yol için iyi türlenmiş bir aile üretmelidir. Kötü türlenmiş bir aile
reddedilir; genelleştirme sabit döngü elemesini haklı çıkarmaz veya keyfi
kanıtları özdeşleştirmez. Adlandırılmış bir hipotezi `rewrite ... at ...` ile
yeniden yazmak bu profilde ayrı, desteklenmeyen bir işlem olarak kalır. Hem
yerel denetleyiciler hem de bağımsız Lean sertifika yeniden oynatması, üretilen
bağımlı işlevleri ve özdeşlik eleyicilerini mevcut kurallarını kullanarak
doğrular.

LLVM olmadan tek başına ana bilgisayar işçisini derleyin:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

Deponun yapılandırılmış Rust araç zinciri gereklidir. Güvenilir bir ana bilgisayar,
paylaşılan `verum_proof::process::run_worker` denetçisi aracılığıyla stdin üzerinde
bir kaynak zarfıyla `verum-source-replay --worker` komutunu çalıştırır. İşçi
yürütmesinin girdi/çıktı, gerçek zaman, CPU, yığın ve bellek sınırları vardır.
İşçinin doğrudan kullanımı düşük düzeyli bir arayüzdür; ana bilgisayar denetçisi
gerçek zaman sınırını sağlar.

Başarılı bir rapor tam kaynak SHA-256 özetini, bildirim bayt aralığını ve
özetini, ayrıntılandırıcı kimliğini, sıralı teleskopu, kapsamlı sonucu, evren
karşılığını ve yerel yargıyı içerir. Ayrıntılandırıcı kimliği ayrıştırıcı ve
çeviri uygulamasını kapsar; yerel denetleyicinin ayrı bir kimliği vardır. Hem
ikame hem de değerlendirmeyle normalleştirme (NbE) yeniden oynatması uyuşmalıdır
(`verum-native/1` veya açıkça seçilen `verum-native-funext/1` altında).
Tüketiciler işçi çıktısını `SourceReport::decode_bounded` veya
`SourceReport::decode_for` üzerinden çözer; bunlar `AdmissionLimits` yapısal
sınırlarının yanında yinelemeli bir `O(1)`-yığın JSON kapsayıcı zarf denetimi
(`REPORT_JSON_NESTING_LIMIT`) uygular, böylece 128 JSON kapsayıcısından daha
derin geçerli kanıt raporları sıradan iş parçacığı yığınlarında temiz biçimde
çözülür.
Kaynak özetleme girdiyi tanımlar; çevirinin doğru olduğunu kanıtlamaz.
Bağımsız ifade/terim kahinleri ve çekişmeli kapsam testleri bu ek sınırı
sınar.

Noesis bu taşıyıcıyı `application/vnd.verum.source+json` olarak kabul eder.
Yalnızca güvenilir başlangıç yapılandırması `--verum-source-checker /absolute/path`
seçeneğini belirler; derlem içeriği ve uzak istekler bir program seçemez. Motor
kaynak ve aralık kimliklerini denetler, teleskoptan tam ifadeyi yeniden kurar,
sertifikanın iddia edilen türüyle eşitliğini denetler ve kendi kurulu
denetleyicisini kullanarak yerel kanıt yeniden oynatmayı yineler. Bir
ayrıntılandırıcı/yerel uyuşmazlığı sonuçsuzdur.

Kesin Kaynak bağımlılıkları makale alıntılarını ve revizyonlarını korur.
Düzyazı ile biçimselleştirmenin anlamsal eşdeğerliğini **sertifikalamazlar**.
Arşiv geri yüklemesi bu baytları ve bağlantıları korur ve doğrulama yeniden
çalıştırılır. Bir revizyon için alınan bir rapor, tarihsel bir anlık görüntü
üzerinden değiştirilmiş bir kanıtı veya gelecekteki bir revizyonu sertifikalayamaz.

### Kaynak hatalarını konumlandırma {#locating-source-errors}

Başarısız bir kaynak raporu `diagnostic_span` içerebilir: yarı açık bir UTF-8
bayt aralığı ve bu kesin parçanın SHA-256 özeti. Tam kaynak özeti ve seçilen
bildirim bağlamını bağlar. Aralık seçilen bildirim aralığından bağımsızdır;
bir modül ayrıştırma hatası bu bildirimin dışında oluşabilir. Boş bir aralık,
girdinin sonu dahil bir ekleme noktasını işaretler.

Bir tüketici vurgulamadan önce sınırları, UTF-8 sınırlarını ve her iki özeti
denetler. Metin alanları UTF-16 koordinatları kullanır ve CRLF'yi LF'ye
normalleştirebilir: gezinme, saklanan kaynağı değiştirmeden bu izdüşümü hesaba
katmalıdır. Metin, bildirim veya izdüşüm artık eşleşmiyorsa istemci başka bir
yerde benzer bir sözcük aramak yerine yeni bir denetim ister. Bir grafik
denetçisi kesin denetlenmiş revizyonu okur, hiçbir zaman sessizce en son
revizyonu ikame etmez.

Rapor birincil ayrıştırıcı tanısını veya bilinen en içteki ayrıntılandırma
aralığını saklar. Kapsamlı bir hata listesi değildir. Bu isteğe bağlı alan
olmadan oluşturulan tarihsel raporlar okunabilir kalır; başarılı raporlar
bunu dışarıda bırakır. Koordinatlar kanıt yetkisi sağlamaz. Parantezler
mantıksal bir kural eklemeden ifadeleri gruplar: çevrelenen terim aynı yerel
denetimlerden geçmelidir.

### Kaynaktan hedefe sınırı {#source-to-goal-boundary}

Bir kaynak bildirimi ve doğru türlenmiş bir çekirdek terimi farklı girdilerdir.
Daha eski derleyici/taktik köprüsü, yukarıdaki kapsamlı kaynak profilinden farklı
bir API'dir. Kabul sınırları geçerliliğini korur:

| Giriş noktası | Kabul edilen girdi veya açık ret |
|---|---|
| `from_theorem_decl` | Desteklenen önerme sözlüğündeki parametresiz, öncülsüz teorem/lemma önermeleri; soysal parametreler, değer parametreleri ve `requires` yan tümceleri `UnsupportedExpression` döndürür |
| `elaborate_theorem` | Aynı hedef dönüşümünü kullanır ve desteklenen bir kanıt gövdesi gerektirir; desteklenmeyen hedef çevirisi hiçbir sertifika üretmez |
| `from_fn_decl` | Kaynak işlev-sözleşme dönüşümü `UnsupportedExpression` döndürür; imza, sonuç, gövde ilişkisi ve bağlaç semantiği bu köprü tarafından sağlanmaz |
| `from_refined_type` | Kaynak iyileştirme dönüşümü `UnsupportedExpression` döndürür; gerçek taban türü ve bağlayıcısı `Universe(0)` ile değiştirilmez |
| `VerificationGoal` / `from_refinement` | Açık biçimsel hedef inşası kullanılabilir kalır; `from_refinement` taban türü için çağırıcı tarafından sağlanan bir çekirdek `Term` değeri ve desteklenen bir yüklem/bağlam gerektirir |

Düşük düzeyli API'ler doğru kapsamlanmış biçimsel girdiler gerektirir. Keyfi
bir kaynak bildiriminin çevirisini tesis etmezler ve bir hedef inşa etmek
onu kanıtlamaz. Derleyiciye dönük çalışma zamanı ve SMT sözleşme denetimi,
kendi kanıt ve güven sınırlarına sahip ayrı yollardır.

Boole değişmez önermeleri, kaynak çeviricisinin desteklediği kodlamanın
dışındadır. CLI, desteklenmeyen ayrıntılandırmayı `Skipped` olarak bildirir;
`--allow-empty` istenmedikçe her teoremin atlandığı bir çalıştırma başarısız
olur. Bir kabul profili, kanıt kapsamı iddia etmek için bu geçersiz kılmayı
kullanmamalıdır.

Serbest önerme atomları opak biçimsel parametreler olarak genelleştirilebilir;
bu, bildirilen bir kaynak parametresinin türünü çevirmekten farklıdır.
Noesis kesin biçimsel `claimed_type` değerini amaçlanan ifadeye bağlamalıdır.
Bir üreticinin "doğrulandı" etiketi bu örtüşmeyi tesis etmez.
[Dış kanıt dışa aktarıcısı](./proof-export.md), kesin türlenmiş kaynak
ifadesini koruyabilene kadar kanıt hedeflerini reddeder.

Kaynak sınırı
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
ve [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs)
dosyalarında uygulanmıştır.

`Certificate.metadata` mantıksal kabul için incelenmez. Oraya yerleştirilen
bir teorem adı, kaynak yolu, temel etiketi veya iddia edilen kaynak sayısı
bir tüketiciye yetki vermemelidir.

## Kabul ve reddi yeniden üretme {#reproduce-acceptance-and-rejection}

Bir Verum dili deposu kopyasından ikili dosyayı açıkça seçin:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Özdeşlik sertifikası kabul edilmelidir. Serbest değişken sertifikası ise
bağlanmamış değişken tanısıyla reddedilmelidir. Bir kurulum, ayrıştırma veya
süreç hatası beklenen olumsuz sonuç değildir. Yeni derlenmiş bir denetleyici
değerlendirilirken `VERUM_BIN` değişkenini o kesin ikili dosyaya ayarlayın;
genel olarak kurulu bir çalıştırılabilir dosya kaynak değişikliklerini
içermeyebilir.

Depoya eklenmiş sertifika koleksiyonu ve karşılaştırma mekanizmaları için:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Bunlar ayrı denetimlerdir. Kütüphane denetimi saklanan sertifikaları
çalıştırır. Süreç içi karşılaştırma; doğrudan ve NbE algoritmalarını ve
doğrudan algoritmayı saran manifesto destekli bir sarmalayıcıyı içerir. Lean
karşılaştırması Verum'un Lean ile yazılmış referans denetleyicisini çalıştırır;
her Verum teoremini Lean'in kendi nesne mantığında kanıtlamaz. Eksik yabancı
araçlar, atlanan girdiler ve denetleyici uyuşmazlıkları raporda görünür
kalmalıdır. Noesis bir kabul makbuzu yayımlamadan önce seçilen denetimlerinin
tamamlanmasını zorunlu kılmalıdır.

Kaynak ve test sahipliği için
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
ve [kanonik örneklere](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples)
bakın.

## Tanılardan yeniden yapılandırmanın sınırları {#limits-of-reconstruction-from-diagnostics}

İki geçmiş özdeş saklanan tanılar üretiyor ancak tarihsel bir sorguya farklı
yanıtlar gerektiriyorsa, bu tanıların hiçbir tümel çözücüsü her ikisi için de
doğru yanıt veremez. Bu, **eksiksiz** saklanan temsilin eşitliğini gerektirir;
seçilmiş bir alan alt kümesinin eşitliği yetersizdir. Genel sonuç
`VerumExternalReplay.DiagnosticFactorization` içinde kanıtlanmıştır ve
`verification/certificates/check_diagnostic_fibres.py` tarafından taşınabilir
sertifikalar olarak denetlenir. Bunu bir depolama veya birleştirme uygulamasına
uygulamak, izdüşüm çakışması ve farklı yanıtlar için ayrı kanıt gerektirir.
Bu uygulamayı sertifikalamaz.

## Noesis'in saklaması gereken kanıtlar {#evidence-that-noesis-must-retain}

Aşağıdaki, mevcut `.vproof` tel biçiminden ayrı bir tüketici sözleşmesidir.
SYNARC'a bağımlı olmadan uygulanabilir.

| Kayıt | Gerekli anlam |
|---|---|
| İfade | Kesin biçimsel ifade, kodlaması ve insan tarafından okunabilir iddiayla kararlı bağlantı |
| Ortam | Varsayımlar, tanımlar, içe aktarmalar ve içerik kimlikleri; seçilen mantıksal temel |
| Yapay olgu | Kesin sertifika baytları ve bir içerik özeti; üreticinin köken bilgisi |
| Denetleyici profili | Çalıştırılabilir dosya kimliği, denetleyici/kalkülüs sürümü, çözme politikası ve çağrı |
| Kaynak politikası | Bildirilen sınırlar, mevcut olduğunda gözlenen kullanım, zaman aşımı veya tükenme sonucu |
| Sonuç | Tanılarla birlikte bu profil tarafından kabul edildi, sertifika reddedildi veya tamamlanmamış/kullanılamayan denetim |
| Çeviri | Kaynak/hedef ifadeleri ve amaçlanan anlamlarının örtüştüğüne dair kanıt |

Reddedilen bir sertifika, iddia edilen teoreminin değillemesini kanıtlamaz.
Tamamlanmamış bir denetim ne teoremi ne de değillemesini kanıtlar. Başarılı
bir denetim, profilin varsayımları altında biçimsel yargıyı kanıtlar; doğal
dil açıklamasını veya dünya hakkındaki deneysel bir iddiayı doğrulamaz.

Her bağımlılık değişikliği yeni bir doğrulama bağlamı oluşturur. Sonuçlar
yalnızca tam ifade, ortam ve politika kimlikleri hala eşleştiğinde veya
denetlenmiş bir aktarım gerekli korunmayı tesis ettiğinde yeniden
kullanılabilir. Özdeş bir teorem başlığı veya atıf dizesi yetersizdir. Anlamını
sessizce yeniden yazmak yerine eski bağlamı için eski makbuzu saklayın.

## Temeller ve çeviriler {#foundations-and-translations}

`foundation_profile::FoundationDistribution` bildirilen çerçeve atıflarını
sınıflandırır, çözümlenmemiş adları bildirir ve bilinen uyumsuzlukların sonlu
bir koleksiyonunu denetler. Özellikle UIP/teklik (univalence) çelişkisi aynı
tür/evren kapsamında yorumlanmalıdır: kısıtlı bir kümeler ailesi için UIP,
tekdeğerli (univalent) bir evrendeki tüm türler için UIP iddia etmekten
farklıdır. Tek başına bir kategori etiketi bu ayrımı çözemez.

Noesis kuram ortamlarını ayrı tutmalı ve yorumları açık hale getirmelidir.
`A` kuramından `B` kuramına bir `T` çevirisi için kanıt korunması, çevrilen
varsayımlar kaydedilmiş olarak kabul edilen her kaynak türetmesinden
`A ⊢ p : P` bir hedef türetmesine `B ⊢ T(p) : T(P)` gerekçeli bir eşleme
gerektirir. Sadakat, koruyuculuk ve eşdeğerlik daha güçlü özelliklerdir ve
kendi argümanlarına ihtiyaç duyar. `T(P)` ifadesini bir aksiyom olarak
ekleyen bir hedef dosya kaynak kanıtını aktarmamış, bir varsayım kaydetmiştir.

Bu nedenle [Kanıt dışa aktarımı](./proof-export.md) ve
[dış kanıtlayıcı yeniden oynatması](../architecture/external-prover-verification.md)
gerçekten denetledikleri yapay olguya göre sınıflandırılmalıdır: ifade
iskeletleri, biçimsel türetmeler ve koşullu üst-kuram dışa aktarımları farklı
kanıtsal güce sahiptir.

## Kaynak disiplini {#resource-discipline}

Yerel sertifika kabulü, yapısal gezinti sırasında bağlayıcı kapsamını denetler.
Kapsam dışı bir değişken, atılan argümanlar, veri türü alanları ve tümevarım
dalları içindeki kullanımlar dahil olmak üzere `admission` aşamasında
`unbound_variable` üretir. Başarılı kapsam doğrulaması başarılı tür
denetimi anlamına gelmez.

Bir kanıt hizmeti güvenilmeyen yapay olguları kabul eder. Sınırlar çözmeyi,
terim boyutunu ve derinliğini, dönüştürmeyi, bellek ayırmalarını ve dış süreci
kapsamalıdır. Tek bir indirgeme yordamındaki yakıt sayacı tüm doğrulama
işlemini veya tepe RAM kullanımını sınırlamaz. Seçilen denetleyicinin bu
garantileri sağlamadığı yerlerde süreç yalıtımı ve dış kaynak sınırları
kullanın.

Amaçlanan sözleşme kanıtta monotondur: bir bütçeyi tüketmek yeni bir mantıksal
yetki vermez. Bir hizmet, ifadeyi ve ortamı koruyarak daha büyük bir bütçeyle
yeniden deneyebilir. Makbuzu sınırlı bir denemeyi tamamlanmış bir redden
ayırmalı ve kırpılmış bir normal biçimi ileri sürülen bir normal biçime
dönüştürmemelidir.

## Bu mimarinin mümkün kıldıkları {#what-this-architecture-makes-possible}

Verum'un yararlı yönü, çalıştırılabilir kod, kanıt terimleri ve kuram
bağımlılıkları arasında ortak, incelenebilir bir arayüzdür. Noesis için bu,
birkaç somut yeteneği destekler:

- **Varsayım farkındalıklı bilgi yeniden kullanımı:** bir temel, tanım veya
  içe aktarılan teorem değiştiğinde hangi sonuçların kullanılabilir kaldığını
  korur.
- **Denetlenmiş kuramlar-arası çalışma:** sözcük dağarcığı çevirilerini kanıt
  koruyan yorumlardan ayırır ve her köprünün yükümlülüklerini saklar.
- **Çoklu kanıt üreticileri:** insanlar, taktikler, çözücüler ve bilişsel
  ajanlar aynı kabul arayüzü üzerinden yapay olgu önerebilir. Kimlikleri kanıt
  gereksinimini değiştirmez.
- **Sınırlı, gözden geçirilebilir doğrulama:** tamamlanmamış çalışmaları
  eyleme geçirilebilir, yeniden üretilebilir ve tesis edilmiş iddialardan ayrı
  tutar.

Bunlar test edilebilir arayüzlere sahip mimari gereksinimlerdir. Tamamlanma,
gerçek bir bağdaştırıcının bu ayrımları içe aktarma, denetleme, depolama ve
geri getirme boyunca koruması anlamına gelir. Profil genel bir tutarlılık
karar vericisi, evrensel bir temel veya otomatik kanıt çevirisi varsaymaz.

---
sidebar_position: 34
title: Dil Yasaları
description: "Tüm hata sınıflarını ifade edilemez kılan iyi biçimlilik kuralları — yapıcı görünürlük ufku ve mantıksal eşitlik netliği."
locale: "tr"
canonicalId: "language/language-laws"
canonicalSha256: "6eb710511af9503b"
slug: "/tr/docs/language/language-laws"
---

# Dil Yasaları {#language-laws}

Verum'un tasarım felsefesine göre en değerli güvenceler, dilin
**ihlal edilmesini ifade edilemez** kıldığı güvencelerdir — bir linter
tarafından yakalanan ya da derleyici tarafından onarılan değil, doğrudan
dilin bir parçası olmayan durumlar. Bu sayfa *dil yasalarını* (language
laws) belgeler: dilbilgisinin üzerine katmanlanan iyi biçimlilik
kuralları. Öncelik ve ayrıştırma hiçbir yasa tarafından değiştirilmez —
bir yasa yalnızca anlamı sessizce şaşırtıcı olacak programları reddeder.

Yasalar üç aşamada devreye girer: **warn** (varsayılan — ihlaller bir
tanılama ile derlenir), **strict** (`VERUM_LANGUAGE_LAWS=strict` —
ihlaller hatadır) ve nihayetinde belgelenmiş bir eski uyumluluk kaçış
yoluyla varsayılan olarak katı (strict) kip. `VERUM_LANGUAGE_LAWS=legacy`
bunları tamamen susturur.

:::caution{title="Kip yalnızca bir ortam değişkenidir"}
`--language-laws` bayrağı yoktur. `verum check --language-laws=strict`
komutu `error: unexpected argument '--language-laws' found` hatasıyla çıkar;
değişken süreç başına bir kez okunur, bu yüzden komut üzerinde ayarlayın:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Warn (uyarı), programın hâlâ derlendiği ve şüpheli çözümlemenin hâlâ
gerçekleştiği anlamına gelir.** Bu aşamanın amacı budur ve aşağıdaki
yasaları okumadan önce bunu görmek faydalıdır. Bu dosya hiçbir şey
bildirmez ve hiç `mount` etmediği bir standart kütüphane türüne ait bir
yapıcıdan bahseder:

```verum
fn main() {
    let x = AdjointReversible;
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Katı (strict) kipin ne yapıp ne yapmadığına dikkat edin: ufuk dışı
çözümlemeyi geri çeker, böylece adın bağlanabileceği hiçbir şey kalmaz ve
ret sıradan bir **bağlanmamış değişken** (`unbound variable`) hatası
olarak gelir. `E430` olarak gelmez ve yasanın "niteleyin veya mount edin"
yardımını taşımaz. Katı kipte bir adın *neden* bağlanmamış kaldığını
bilmeniz gerektiğinde uyarı metnine başvurun.

## Yasa 1 — Yapıcı görünürlük ufku {#law-1-constructor-visibility-horizon}

Yalın (nitelenmemiş) bir varyant yapıcısı yalnızca sahip olan toplam türü
dosyanın *mount ufkunda* olduğunda geçerlidir:

* tür **aynı dosyada bildirilmişse**, veya
* tür dosyanın **açık bir `mount` deyimiyle adlandırılmışsa** (doğrudan
  ya da süslü parantezli bir liste aracılığıyla — bir varyant adını
  mount etmek sahip olan türü ufka getirir), veya
* tür üç **ön yükleme taşıyıcısından (prelude carriers)** biriyse:
  `Maybe`, `Result`, `Ordering` — bunların yapıcıları (`Some`, `None`,
  `Ok`, `Err`, `Less`, `Equal`, `Greater`) her yerde yalındır.

Ufuk dışında yapıcıyı nitelenmiş olarak yazın: `Type.Variant`. Küresel
(glob) mount deyimleri (`mount m.*`) türleri ve işlevleri içe aktarır
ancak yalın yapıcı ufkunu **genişletmez**.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // ufukta: açıkça mount edilmiş
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // nitelenmiş: her zaman geçerli
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: türünün mount ufku dışında yalın yapıcı —
                                // `SomeOtherEnum.StrayCase` yazın veya mount edin.
                                // Varsayılan aşamada bir UYARI: bu işlev derlenir
                                // ve `StrayCase`, sahip çözümlemesinin seçtiği
                                // türe bağlanır. Yalnızca `VERUM_LANGUAGE_LAWS=strict`
                                // altında bir hatadır.
}
```

### Neden {#why}

İki farklı kütüphane modülü meşru olarak aynı varyant yazımlarını yeniden
kullanabilir (bir güncelleme kancası işlemi *ve* bir denetim olayı olarak
`UoInsert`; bir varyantı `IoError` olarak yazan bir düzine tür). Bir ufuk
kuralı olmadan yalın bir yapıcıyı çözümlemek küresel eşitlik bozma
sezgileri gerektirir — ve herhangi bir sezgi bazen *sessizce* yanlış
sahibi seçerek yanlış türde veya yanlış etiketle bir değer inşa eder.
Ufuk, sahibi **dosyanın yerel, belirlenimci bir gerçeği** haline getirir:
ya tam olarak bir mount edilmiş tür bu adı bildirir ya da program bunu
açıkça söyler.

Tanılamalar: `E430` (ufuk dışı, aday sahipleri listeleyen bir "bunu mu
demek istediniz" önerisiyle) ve `E431` (iki ufuk türü aynı yapıcıyı
bildirir — belirsizliği gidermek için niteleyin).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: bare constructor 'Pending' is ambiguous between visible owners A, B
let y = A.Pending;    // açık niteleme: belirsizlik yok
```

`E431` bildirim sırasından bağımsız olarak üretilir — `A` ve `B` yer
değiştirse de bir sahibi sessizce seçmek yerine aynı belirsizlik
tanılamasını üretir. Varsayılan **warn** aşamasında tür denetleyicisi
`E431` bildirir ve bayt kodu indirme (lowering) aşaması çözümlenmemiş
belirsiz bir yapıcıyı yine reddeder; `VERUM_LANGUAGE_LAWS=strict` altında
`E431` kesin bir hatadır. Beklenen bir sahip türü sağlamak (örneğin bir
işlev parametresi veya dönüş türü açıklaması) ya da yapıcıyı nitelemek
(`A.Pending`) bunu temiz bir şekilde çözer.

## Yasa 2 — Mantıksal eşitlik netliği {#law-2-boolean-equality-clarity}

Yalın bir `&&` / `||` zinciri içinde, **her iki işleneni de `Bool` olan**
bir `==` veya `!=` işleminin kardeş bağlacı da bir mantıksal atom
olduğunda parantez içine alınması gerekir:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // açık: sorun yok
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: `a && (a == a)` olarak ayrıştırılır,
                                // ki bu yalnızca `a` demektir — Bool
                                // işlenenleriyle HER İKİ okuma da tür denetiminden geçer,
                                // bu yüzden yanlış ayrıştırma sessiz kalır
{
    a
}
```

Sıradan karşılaştırmalara dokunulmaz — `x == a || x == b` ve
`n >= 0 && flag == true` olduğu gibi kalır.

### Neden {#why-1}

Çoğu dilde olduğu gibi Verum'da da `==` işleci `&&` işlecinden daha sıkı
bağlanır ve bu değişmeyecektir — bir öncelik değişikliği mevcut
programları sessizce yeniden ayrıştırır; ki bu, herhangi bir hatadan daha
kötü olan tek geçiş tehlikesidir. Sorun daha dardır: işlenenler mantıksal
(boolean) olduğunda *her iki* okuma da tür denetiminden geçer, bu yüzden
hiçbir şey size programın söylediğinden başka bir anlama geldiğini
bildirmez. `requires`/`ensures` yan tümcelerinde bu mümkün olan en kötü
hata kipidir — yanlış ifade edilmiş bir mantıksal yasa bir totolojiye
dönüşebilir ve *boş yere (vacuously) kanıtlanabilir*. Yasa bu sessiz
sapmayı, gerçek ayrıştırmayı her iki parantezli okumayla yan yana
yazdıran `E432` hatasına dönüştürür.

## Yasa 3 — Reddedilemez bağlama {#law-3-irrefutable-binding}

Üç konum tam olarak bir değere karşı tam olarak bir kez bağlama yapar, bu
nedenle bunların herhangi birinde kullanılan bir örüntünün her seferinde
eşleşmesi gerekir: bir **işlev parametresi** (çağıranın geçirdiği
herhangi bir değerle eşleştirilir), yalın bir **`let`** ve bir
**kavrayışın `let` yan tümcesi** (satır başına bir kez bağlanır).

```verum
let n = 5;
let 7 = n;                       // E429: bir değişmez değer pek çok değerden yalnızca biriyle eşleşir
let 1..=9 = n;                   // E429: bir aralık, aynı itiraz
let 1 | 2 = n;                   // E429: bir seçenek başarısız olabilir

set{ y for x in xs let 7 = x }   // E429: yan tümce satır başına bir kez bağlanır
```

Reddedilebilir durumun kendi üretimi vardır — `let … else { … }` — ve
bir kavrayış, bağlama yapmadan *önce* bir `if` yan tümcesiyle filtreler:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Neden {#why-2}

Eşleşmeyen bir örüntü hiçbir şey bağlamaz ve hiçbir şey bunu söylemez.
İlk olarak parametre durumu ölçüldü: `Event.Click(999)` ile çağrılan
`fn handle(Event.Keypress(code): Event)`, `Int` döndüreceği bildirilen
bir işlevden ham bir varyant tutamacı döndürdü — bir panik değil, yük
(payload) değil, yanlış türde yanlış bir değer. Kavrayış durumu daha
kötüdür, çünkü indirme (lowering) biçimi eşleşme testi olmayan koşulsuz
bir bağlamadır: bağlama, denetlenmemiş bir yük yuvası tutar ve üzerindeki
ilk alan okuması boş işaretçiyi (null) çözer.

Yasa 1 ve 2'nin aksine bu yasa aşamalı değildir — E429 her üç konumda da
uyarı kipi olmaksızın bir hatadır, çünkü programın çalışmasının
amaçlandığı hiçbir okuma yoktur.

:::caution{title="Varyant kısmı henüz zorunlu kılınmıyor"}
`else` olmadan `let Maybe.Some(x) = v;` hâlâ kabul edilmekte ve hâlâ
denetlenmemiş bir yük bağlamaktadır. Bir varyant için reddedilebilirliğe
karar vermek çözümlenmiş türü gerektirir — tek varyantlı bir newtype
üzerindeki `let UserId(n) = id;` her zaman eşleşir ve yasal kalmalıdır —
oysa E429'u yükselten denetim örüntünün sözdizimini okur. Kaynak ağacı
`else` olmadan nitelenmiş hiçbir `let Type.Variant(…)` içermez ve birini
ayrıştıran beş yer zaten `let … else` kullanır. Sayım tek satırdır ve
yazdırdığı sayı önemli olandır:

```bash
grep -rnE '^\s*let\s+[A-Z][A-Za-z0-9_]*\.[A-Z][A-Za-z0-9_]*\(' \
     --include='*.vr' core vcs core-tests tests \
  | tee /dev/stderr | grep -vc else
```

Standart hataya beş satır ve `0` — hiçbiri `else` olmadan değil. Tür
birden fazla varyanta sahip olduğunda her zaman bu şekilde yazın.
:::

## Doğrulama ile etkileşim {#interaction-with-verification}

Yasa 1 ve 2 öncelikle kanıt yüzeyi için vardır. Boş yere sağlanan
(vacuous) bir `ensures` başarısız olan birinden daha kötüdür; yanlış
sahibe bağlanan bir yapıcı, yanlış tür hakkında bir yükümlülük
oluşturur. `@verify(thorough)` ve belirlenimci profil altında bu yasaların
katı (strict) kipi örtük olarak geçerlidir. Yasa 3 aşamalandırma
gerektirmez — gerçekleşmemiş bir bağlama, kendi değeri hakkında bir kanıt
yükümlülüğü taşıyamaz.

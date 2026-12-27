---
sidebar_position: 8
title: "Kanıt Derlemleri"
description: "Verum üzerinde büyük ölçekli kanıt derlemlerinin nasıl yapılandırıldığı — düzen, katmanlandırma, durum takibi, sürüm kapısı CI."
locale: "tr"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/tr/docs/verification/proof-corpora"
---

# Kanıt derlemleri {#proof-corpora}

Verum'un doğrulama altyapısı — katmanlı `@verify(...)` dağıtımı,
`@framework(name, "citation")` aksiyom atfı, LCF tarzı `verum_kernel`,
`verum audit --framework-axioms`, `verum audit --proof-honesty` ve
`verum check-proof` — **herhangi** bir büyük ölçekli kanıt derlemini
desteklemek üzere tasarlanmıştır.

Bu sayfa Verum üzerindeki bir kanıt derleminin nasıl göründüğünü
açıklar: cog düzeni, teoremleri güven düzeyine göre katmanlandırma
biçimi, CI'da zorunlu tutulan denetim envanterleri ve her güvenilir
varsayım ile sertifikayı yeniden oynatılabilir kılan yayımlama iş akışı.

## Hızlı başlangıç {#quick-start}

Birlikte doğrulanan bir temel lemma ve türetilmiş bir teorem içeren minimal katmanlı bir derlem dosyası çalıştırın:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Kanıt derlemi nedir {#what-a-proof-corpus-is}

Bir kanıt derlemi, Verum'un paket kayıt defterindeki — aşağıdaki
özelliklere sahip — harici bir projedir (bir cog):

1. Belirli bir matematiksel veya bilimsel konuyu kapsayan `theorem`,
   `lemma`, `corollary` ve `axiom` öğelerinden oluşan bir koleksiyon
   bildirir.
2. Güvenilir sınırın `verum audit --framework-axioms` aracılığıyla
   sayılabilir ve `verum audit --framework-conflicts` ile karşılıklı
   tutarlılığının denetlenebilir olması için bildirimlerini
   `@framework(name, …)` etiketleriyle katmanlandırır.
3. Sürüm kapısı teoremleri için `@verify(certified)` stratejisini, iç
   lemmalar içinse daha düşük stratejileri (`fast` / `static` / `formal`
   / `proof` / `thorough`) seçer.
4. Kabul edilen her varsayımı ve kaynak karşılığını açık tutarak yerel
   kanıt sertifikalarını (`verum-native/1`, `.vproof`) güvenilir
   çekirdek (`verum check-proof`) üzerinden yeniden oynatır.

Bir derlem stdlib uzantısı değildir — Verum'un bir *tüketicisidir*.
Verum'un stdlib'i ilkelleri (`core.math`, `core.theory_interop`,
`core.proof.tactics`, `core.verify`) sağlar; derlemler bunları
disipline özgü teorem kütüphaneleri halinde bir araya getirir.

## Tipik düzen {#typical-layout}

Bir Verum kanıt derlemi, ek düzenleme kurallarına sahip sıradan bir
cog'dur:

- araştırma profili bildirimine (zaman aşımları, `[verify]`
  varsayılanları ve adlandırılmış profiller, izin verilen çerçeve aksiyomu
  kümesi) sahip bir `Verum.toml`;
- temellerden giderek katmanlanan içeriğe doğru alt dizinlere ayrılmış
  `src/`. Fiziksel / kategorik derlemler tarafından kullanılan tipik
  katman adları:
    - **foundations** — derlemin atomik türleri, değişmezleri, denge
      denklemleri;
    - **combinatorial** — analitik katmanı destekleyen sayımlı veya
      sonlu yapı içeriği;
    - **analytical** — üsler, asimptotikler, yakınsama (Banach veya
      daha güçlü);
    - **statistical** — entropi, metrik, bilgi kuramsal içerik;
    - **categorical** — Grothendieck sitesi, yapışkan (cohesive) kiplikler,
      ∞-topos kapanımı (çerçeveye koşullu);
    - **hott** — Lawvere sabit nokta tarzı öz-başvuru, yol değerli
      teoremler, HoTT'a özgü özdeşlik akıl yürütmesi;
    - **core_theorems** — derlemin etrafında örgütlendiği üst düzey
      sonuçlar;
    - **fundamental_closures** — tüketicilerin alt akışta alıntıladığı
      sürüm kapılı manşet teoremleri;
- regresyon testleri, sayısal referans çapraz kontrolleri ve
  değiştirilmiş sonuçların reddedildiğini doğrulayan negatif kontroller
  içeren bir `tests/` ağacı;
- `verum check-proof` tarafından denetlenen yerel `.vproof`
  sertifikalarını (artı `verum export --to typed-ir` veya
  `verum export --to owl2-fs` tarafından üretilen türlenmiş IR ya da
  OWL 2 ontoloji dışa aktarımlarını) barındıran bir `certificates/`
  ağacı;
- `verum audit` ve `verum verify --ladder --ladder-format json`
  tarafından üretilen makine üretimi denetim raporları.

Bu düzeni izleyen her derlem aşağıda açıklanan sürüm kapısı CI
uygulamasından yararlanır.

## Katmanlandırma {#stratification}

Sağlam çekirdek ile çerçeveye koşullu içeriği birleştiren derlemler,
teoremleri dört katmana ayırır:

| Katman                        | Açıklama |
|-------------------------------|----------|
| **Sağlam çekirdek (Rigorous core)** | Verum'un bağımlı / iyileştirme / kübik tür kuramı içinde ilk ilkelerden kanıtlanabilir. En yüksek sağlamlık katmanı; teoremin kendisinde `@framework` etiketi yoktur. |
| **Çerçeveye koşullu (Framework-conditional)** | Harici matematiksel çerçevelerden varsayılan sonuçlara dayanır (ör. Lurie HTT, Schreiber DCCT, Connes yeniden inşası, Petz sınıflandırması, Arnold–Mather felaket kuramı, Baez–Dolan tutarlılığı). Bu tür her bağımlılık `@framework(name, "citation")` aracılığıyla bildirilir. |
| **Katmanlı / yorumlayıcı (Stratified / interpretive)** | Karma sağlamlıkta içerik — kısmen sağlam, kısmen yorumlayıcı; sertifikalı çekirdekten açıkça ayrılmıştır. |
| **Çeşitli (Miscellaneous)**   | Tarihsel notlar, sonuçlar (corollaries), tanımsal açılımlar. |

`@framework` işaretçileri katmanları makine tarafından denetlenebilir
kılar: `verum audit --framework-axioms` derlemdeki çerçeveye koşullu
her bildirimi alıntılarıyla birlikte listeler ve
`verum audit --framework-conflicts` uyumsuz temel bileşimlerini
(örneğin UIP'nin tekdeğerlilik / univalence ile eşleştirilmesi gibi)
reddeder.

## Her Verum özelliğinin bir derlem için önemi {#why-every-verum-feature-matters-for-a-corpus}

| Verum özelliği          | Derlem kullanım yeri |
|-------------------------|----------------------|
| **İyileştirme türleri** | `type FiniteDim is Dimension { self == 7 };` bir alan kısıtını tür düzeyinde sabitler — doğrulama motoru çalışma zamanı denetimi olmadan her çağrı noktasında uyumluluğu çözümler. |
| **Bağımlı Σ / Π**       | Uzunluk dizinli diziler (ör. Kraus operatörlerinin); kule kurulumları için Π-türleri; spektral üçlü verisi için Σ-türleri. |
| **Kübik HoTT**          | Yol değerli teoremler (`Path<A>(ρ*, φ(ρ*))` aksiyomatik değil hesaplamalıdır). Zor problem meta-argümanları (Gödel-Lawvere pozitifliği) yol türlerini gerektirir. |
| **`@framework(...)`**   | Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan kaynaklı her alıntı türlenmiş bir özniteliktir. `verum audit --framework-axioms` kesin kümeyi listeler. |
| **`verum verify`**      | Doğrulama yeteneği yönlendiricisi üzerinden iyileştirme ve `ensures` yükümlülüklerini çözümler ve `@verify(...)` ek açıklamalarını 13 stratejili merdiven boyunca değerlendirir (`--ladder`). Bir adım başarısız olduğunda tanılamada karşı örnekler otomatik olarak görünür. |
| **`verum check-proof`** | Evren yükseltme meta-denetimleri (`--meta-mode`) dahil olmak üzere kapalı `.vproof` sertifikalarını `verum_kernel` üzerinden yeniden oynatır. |
| **`verum export`**      | Sürümlendirilmiş türlenmiş IR (`--to typed-ir`) ve OWL 2 İşlevsel Sözdizimi ontolojileri (`--to owl2-fs`) üretir. Yabancı kanıt hedefleri (`coq`, `lean`, `dedukti`, `agda`, `metamath`) tam ifade koruyucu kanıt çevirisi etkinleştirilene kadar reddedilir; bkz. **[Kanıt dışa aktarma](./proof-export.md)**. |
| **`verum audit`**       | Sürüm kapısı denetçisi. Çerçeve aksiyomlarını listeler (`--framework-axioms`), temel çakışmalarını tespit eder (`--framework-conflicts`), sözdizimsel kanıt gövdesi biçimlerini denetler (`--proof-honesty`) ve `@verify(...)` merdiven monotonluğunu denetler (`--verify-ladder`). |

## Durum takibi {#status-tracking}

Derlemler teorem durumunu elle sürdürülen tablolar yerine doğrudan
makine tarafından okunabilir CLI çıktısından takip eder:

- `verum audit --framework-axioms --format json` — her `@framework`
  bağımlılığı ve alıntısı;
- `verum audit --proof-honesty --format json` — her üst düzey `axiom`,
  `theorem`, `lemma` ve `corollary` öğesinin sözdizimsel sınıflandırması
  (ayrıştırma ve kaynak tanılamaları dahil);
- `verum verify --ladder --ladder-format json` — doğrulama merdiveni
  boyunca bildirim başına `@verify(strategy)` dağıtım kararları.

Bir derlem CI betiği bu JSON raporlarını commit edilmiş taban
çizgileriyle karşılaştırır; böylece sağlam çekirdekli bir teoremin daha
kaba bir `@verify(...)` stratejisine düşmesi, sessiz yeni bir
`@framework` bağımlılığı ya da beklenmeyen bir `axiom` veya `admit`
gibi gerilemeler derlemeyi açıkça başarısız kılar.

## Sürüm kapısı CI entegrasyonu {#release-gate-ci-integration}

Verum üzerindeki bir kanıt derlemi için tipik bir CI ardışık düzeni
dört kapı çalıştırır:

1. **Ayrıştırma + tür denetimi** — `verum check`. Herhangi bir ayrıştırma
   veya tür hatasında başarısız olur.
2. **Tam doğrulama** — `verum verify --mode proof` (ve bildirim başına
   bildirilen `@verify(...)` stratejisini zorlamak için
   `verum verify --ladder --ladder-format json`). Kanıtlanmamış herhangi
   bir yükümlülük veya doğrulama başarısızlığında başarısız olur.
3. **Çerçeve aksiyomu ve çakışma denetimi** —
   `verum audit --framework-axioms --format json` ve
   `verum audit --framework-conflicts`. Çıktı commit edilmiş taban
   çizgisiyle karşılaştırılır; güvenilir aksiyom kümesi kayarsa veya
   uyumsuz bir temel çifti eklenirse CI başarısız olur.
4. **Kanıt dürüstlüğü envanteri + sertifika yeniden oynatma** — eksik
   kanıt gövdelerini, kabulleri (admissions) veya boş (vacuous)
   sözleşmeleri işaretlemek için `verum audit --proof-honesty --format json`;
   derlemin commit edilmiş `.vproof` sertifikaları üzerinde
   `verum check-proof` ile eşleştirilir ve değiştirilmiş sonuçların
   reddedildiğini doğrulayan negatif kontrol testleriyle desteklenir.

Büyük derlemler, doğrulanmış sonuçları CI çalıştırmaları arasında
yeniden kullanmak için teorem başına kapanım-karma önbelleğini
(`verum verify --closure-cache`) veya paylaşılan dağıtık doğrulama
önbelleğini (`verum verify --distributed-cache <URL>`) etkinleştirebilir.

## Yayımlama ve yeniden denetim {#publication-and-re-check}

Bir derlem üç yapıt olarak yayımlanır:

1. **Verum kaynağı** (cog'un kendisi). Verum araç zincirine sahip
   herkes `verum check` ve `verum verify` komutlarını yeniden
   çalıştırarak kesin doğrulama kararlarını yeniden üretebilir.
2. **Yerel kanıt sertifikaları** (`.vproof` / `verum-native/1`
   yapıtlarından oluşan `certificates/` ağacı). İnceleyenler bunları
   `verum check-proof` (`--meta-mode` dahil) üzerinden yeniden oynatabilir
   ve eşlik eden `typed-ir` veya `owl2-fs` dışa aktarımlarını çapraz
   denetleyebilir.
3. **Denetim raporları** (`verum audit --framework-axioms --format json`
   ve `verum audit --proof-honesty --format json` çıktılarından).
   Bunları okuyan herkes tüm güvenilir sınırı ve bildirim envanterini
   bir bakışta görür.

Bu birleşim her iddiayı Verum doğrulama ardışık düzeni, güvenilir
çekirdek denetleyicisi ve insan tarafından incelenebilir aksiyom
envanteri genelinde denetlenebilir tutar.

## Yükseltme ilerlemesi: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty`, her üst düzey `axiom`, `theorem`,
`lemma` ve `corollary` öğesini dokuz türe (`axiom-placeholder`,
`theorem-admitted`, `theorem-vacuous`, `theorem-no-proof-body`,
`theorem-trivial-true`, `theorem-axiom-only`,
`theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) sınıflandıran ve stdout'a düz metin veya JSON
(`--format json`) yazan **yalnızca sözdizimi tabanlı** bir envanter
(`schema_version: 3`, `evidence: "syntax-only"`, `kernel_replayed: false`)
sağlar. Sertifikaları yeniden oynatmak yerine sözdizimini incelediği
için bunu kanıt otoritesi olarak değil incelemeyi düzenlemek için
kullanın.

Varsayılan bir `axiom` öğesini gerçek bir `theorem` öğesine yükseltmek
şunları gerektirir:

1. **Matematiksel iddiayı tam olarak ifade edin** — boş bir `ensures true`
   veya Boole erişimci denetimine indirgemek yerine niceleyicilerini,
   kapsamını ve açık varsayımlarını koruyun.
2. **Biçimsel taşıyıcıları ve bağıntıları tanımlayın** — teoremin
   terimlerini gerçek değişmezlerle `core.math.*` altında (veya derlemin
   kendi temel modüllerinde) sağlanan arayüzlere bağlayın.
3. **Tam olarak o ifadenin denetlenmiş bir kanıt terimini kurun** —
   kalan her öncülü teoremin imzasında görünür tutun ve kanıtı sessiz
   kabuller olmadan çözümleyin.
4. **Sertifika yeniden oynatma ve negatif kontrollerle doğrulayın** —
   sertifikayı çekirdek üzerinden yeniden oynatın ve esaslı biçimde
   değiştirilmiş sonuçların veya zayıflatılmış öncüllerin reddedildiğini
   doğrulayın.

Denetim tarayıcısı, dokuz sınıflandırma türü, v3 JSON şeması ve
sözdizimsel envanterler ile sertifika yeniden oynatma arasındaki sınır
için **[Kanıt dürüstlüğü denetimi](./proof-honesty.md)** sayfasına bakın.

## Ayrıca bkz. {#see-also}

- **[Güvenilir çekirdek](./trusted-kernel.md)** — her derlemin
  sertifikalarının geçtiği LCF çekirdeği.
- **[Çerçeve aksiyomları](./framework-axioms.md)** —
  `@framework(name, "citation")` ek açıklamasının katmanlandırmayı nasıl
  yüzeye çıkardığı.
- **[Kanıt dışa aktarma](./proof-export.md)** — kabul edilen dışa aktarma
  hedefleri, yerel sertifika biçimleri ve yabancı kanıt dışa aktarma
  koşulları.
- **[Kanıt dürüstlüğü denetimi](./proof-honesty.md)** —
  `verum audit --proof-honesty` tarayıcısı, dokuz türlü sınıflandırma ve
  `axiom` → `theorem` yükseltme disiplini.
- **[CLI iş akışı](./cli-workflow.md)** — `verum audit`, `verum verify`,
  `verum check-proof` ve `verum export` komut başvurusu.

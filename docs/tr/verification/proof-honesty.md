---
title: "Kanıt dürüstlüğü denetimi"
sidebar_position: 18
description: "verum audit --proof-honesty ile üst düzey aksiyomları, teoremleri, lemmaları ve sonuçları kanıt gövdesi biçimine göre sınıflandırın."
locale: "tr"
canonicalId: "verification/proof-honesty"
canonicalSha256: "5e9eb66379b7ba0e"
slug: "/tr/docs/verification/proof-honesty"
---

# Kanıt dürüstlüğü denetimi {#proof-honesty-audit}

`verum audit --proof-honesty`, üst düzey aksiyomları, teoremleri, lemmaları ve
sonuçları (corollaries) kanıt gövdesi biçimine göre sınıflandırır. Eksik gövdeleri,
sığ sarmalayıcıları ve yoğunlaşmış bağımlılıkları bulmaya yardımcı olur.
Raporlanan kanıt terimlerini tür denetiminden geçirmez ya da biçimsel bir ifadenin
bir kaynak teoremi sadık biçimde ifade ettiğini kanıtlamaz.

Uzun bir gövde yanlış önermeyi kanıtlayabilir. Tek satırlık bir terim doğru
olanı kanıtlayabilir. İncelemeyi düzenlemek için adım sayılarını kullanın.
Sertifika yeniden oynatma ayrı bir denetimdir.

## Eşlik eden denetimler {#companion-audits-v2--v3-trusted-boundary-surfaces}

| Bayrak | Gözlemlenen kanıt |
|---|---|
| `--proof-honesty` | Bildirim türü ve sözdizimsel kanıt gövdesi biçimi. |
| `--kernel-discharged-axioms` | İçsel işlev ek açıklamaları, tanılama hesaplamaları ve alıntılar. |
| `--apply-graph` | Adlandırılmış bağımlılıklar ve bunların çözümlenmesi. |
| `--reflection-tower` | Bildirilen evren ayak izleri ve sonlu yansıma örnekleri. |
| `--bridge-admits` | Kayıtlı köprü varsayımları ve kökenleri. |
| `--framework-soundness` | Çerçeve alıntısı meta verileri ve sınıflandırması. |
| `--coord-consistency` | Bildirimlere atanan koordinatlar ve bağımlılıkları. |

### Kanıt otoritesi değil, yalnızca kanıt izi {#evidence-not-just-a-count}

`--kernel-discharged-axioms` şema sürüm 3'ü kullanır.
`proof_status: "structural_only"`, `discharge_count: 0` ve ayrı bir
`citation_count` raporlar. `evidence_breakdown` alanı kanıtın kökenini korur:

- `computed`: bir tanılama hesaplaması çalıştı; bu tek başına ek açıklamalı
  teorem için hiçbir kanıt terimi sağlamaz.
- `cited`: bir başvuru kaydedildi; yalnızca alıntı yapılması içeriğini ve
  biçimsel çevirisini denetlemiş olmaz.
- `needs_structural_args`: dağıtıcı, tanılaması için gereken yapısal
  girdilerden yoksundur.

Komut bu doğrulanmamış içsel işlev yükümlülükleriyle veya hatalı biçimlendirilmiş
ek açıklamalarla karşılaştığında sıfır dışı bir çıkış koduyla sonlanır.
Tarihsel komut adı bu sözleşmeyi değiştirmez.

`--apply-graph` benzer biçimde `dependencies_resolved` alanını `proof_status`
alanından ayrı raporlar, `unverified_theorems` sayısını sayar ve bu
yükümlülükler mevcut olduğunda kanıt kapısını başarısız kılar. Çözümlenmiş
bir ad bir uygulamayı, argümanlarını veya öncüllerini denetlemez.

Ortak çekirdek kararı `StructuralOnly`, toplama sırasında bu sınırı korur.
Pozitif örnekler ile kanıt çözümlemesi arasındaki benzer ayrım için
[Yansıma kulesi](./reflection-tower.md) sayfasına bakın.

## Standart kütüphane kanıt kapsamı {#standard-library-proof-coverage}

`theorem` bildirimlerini sayarak veya `axiom` bildirimlerini çıkararak elde
edilen sağlam bir kapsama tahmini yoktur. İddia edilen her sonucu matematiksel
ifadesine, nicelenmiş nesnelerine, varsayımlarına ve gerçek kanıtına göre
inceleyin. Bir taşıyıcı erişimcisi, sayısal sınır, alıntı yılı veya bildirim
işaretçisi adlandırılmış teoremi kanıtlamadan yararlı meta veri ifade edebilir.

Kaynak düzeyinde bir kapsama envanteri; denetlenmemiş bir ifadeyi, varsayılan
bir ifadeyi, açık varsayımlar altında denetlenmiş bir yargıyı ve kaynağıyla
doğrulanmış bir karşılığa sahip denetlenmiş bir yargıyı ayırt etmelidir.
Kabul edilen her sonuç için varsayımları ve denetleyici kimliklerini erişilebilir
tutun.

## Hızlı başlangıç {#quick-start}

```bash
verum audit --proof-honesty
verum audit --proof-honesty --format json > honesty.json
```

Sonucu inceleme için bildirim seçmek amacıyla kullanın. Gerçek kanıt
sertifikasyonunu ayrı olarak çalıştırın; bu komut bunu örtük olarak
gerçekleştirmez.

### Çalıştırılabilir özlü sözleşme {#runnable-substantive-contract}

Kanıt dürüstlüğü denetleyicisinin teoremi totoloji tanılaması olmadan kabul etmesi için çıktıyı girdiyle ilişkilendiren boş olmayan (non-vacuous) sonkoşullar yazın:

```verum
/// Substantive (non-vacuous) postcondition: ties output directly to input without tautology.
fn double_bounded(n: Int) -> Int
    requires n >= 0 && n <= 1_000_000
    ensures result == n + n && result >= n
{
    n + n
}

theorem double_monotonic(a: Int, b: Int)
    requires a >= 0 && b >= a && b <= 1_000_000
    ensures b + b >= a + a
{
    proof by auto
}

fn main() {
    let d = double_bounded(21);
    assert_eq(d, 42);
    print(f"proof-honesty verified: double(21) = {d}");
}
```

## Sınıflandırma anlambilimi {#classification-semantics}

| Tür | Denetimin bulduğu |
|---|---|
| `axiom-placeholder` | Özel olanlar dahil bir aksiyom bildirimi. |
| `theorem-admitted` | İç içe bir taktikte bile olsa gövdede bir `admit` veya `sorry`. |
| `theorem-vacuous` | Sözleşme denetimi ifadeyi işaretledi; örneğin sonuç bir öncülü yinelediği için. |
| `theorem-no-proof-body` | Bildirimin kanıt gövdesi yok. |
| `theorem-trivial-true` | Gövde sayılan hiçbir adım içermiyor. Etiket önermenin doğruluğu hakkında hiçbir şey söylemez. |
| `theorem-axiom-only` | Tek kanıt başı aynı dosyadaki bir aksiyom bildirimiyle eşleşiyor. Aynı ada sahip bir teorem parametresi önceliklidir. |
| `theorem-single-application` | Çözümlenmemiş bir ad dahil başka bir hedefe sahip tek bir uygulama. |
| `theorem-single-step` | Çözücü taktiği veya yalın bir hipotez gibi başka bir tek adım. |
| `theorem-multi-step` | Birden fazla sayılan adım. |

Tarayıcı, kanıt terimlerindeki ve `exact` ifadelerindeki iç içe çağrıları
ve kapanışları (closures) sayar. `apply` adımını argümanları dahil tek bir
taktik olarak sayar. Belirli bir yürütme dalları atlayabilecek olsa bile
dalları ziyaret eder. Bir kabul (admission) diğer tüm gövde sınıflandırmalarına
göre önceliklidir.

Baş (head) sözdizimsel bir ipucudur. Denetim, bir çağrının hangi içe aktarılan
bildirime çözümlendiğini veya bir sertifikanın geçişli olarak hangi
aksiyomları kullandığını belirleyemez. Bir parametre kanıt sağlayabilir ve
bir `requires` yan tümcesi sonucu koşullu kılabilir. Hiçbiri bir tanığın
var olduğunu kanıtlamaz.

## JSON şeması (v3) {#json-schema-v3}

| Alan | İçerik |
|---|---|
| `schema_version`, `evidence`, `kernel_replayed` | `3`, `"syntax-only"`, `false`. |
| `scanned_files`, `parsed_files` | İncelenen dosyalar ve kullanılabilir bir sözdizimi ağacına sahip dosyalar. |
| `parse_errors`, `parse_error_details` | Envanterin okuyamadığı veya ayrıştıramadığı dosyalar, yol ve neden ile birlikte. |
| `rejected_files`, `source_errors`, `source_error_details` | Engelleyici tanılama içeren ayrıştırılmış dosyalar, tanılama sayısı ve ayrıntıları. Bu dosyalardan gelen satırlar görünür kalır. |
| `totals`, `by_lineage` | Türe göre sayılar. `msfs` ve `diakrisis` yol bileşenleri iki soy grubunu tanımlar. |
| `rows` | Dosya, bildirim adı, tür, adım sayıları, `parameter_count` ve `requires_count`. |

Tek bir adlandırılmış adım için `head` adı verir ve `head_origin` eşleşen
bildirimi veya parametreyi açıklar. Eşleşmeyen bir adın kökeni
`unresolved` olur. Tek bir yalın ad olmadığında bu iki alan `null` olur.
`review_required` bayrağı sığ veya eksik gövdeleri, kabulleri, sözleşme
bulgularını ve aksiyom bildirimlerini vurgular. `false` değeri kanıtı
doğrulanmamış bırakır.

Başarısız bir dosya denetimi, JSON envanteri satırlar içerse bile sıfır
dışı bir çıkış durumu üretir. Sayıları kullanmadan önce hem çıkış durumunu
hem de tanılama dizilerini kontrol edin.

## CI kapısı örüntüsü {#ci-gate-pattern}

Bir proje, eksik kanıt gövdelerini veya beklenmeyen aksiyom bildirimlerini
reddetmek için envanteri kullanabilir. Bu tür denetimler kaynak hijyenini
zorunlu kılar. Doğruluğun bir göstergesi olarak daha fazla kanıt adımı
zorunlu kılmayın: bu, bir terimi ilgisiz ara bağlamalara bölmeyi
ödüllendirir.

Kanıt kabulü için eşleşen bir biçimsel ifade, açık varsayımlar ve
başarılı sertifika yeniden oynatma isteyin. Sonucu, bir öncülü veya
bağlı bir değişkeni değiştiren ve ret gerektiren negatif kontroller
ekleyin. Sözdizimsel envanter ve sertifika kapısı farklı amaçlara hizmet
eder.

## `axiom` öğesini `theorem` öğesine yükseltme {#promoting-axiom-to-theorem}

1. Özgün matematiksel iddiayı tüm kapsamı ve varsayımlarıyla ifade edin.
2. Bu sözcüklere biçimsel anlam kazandıran taşıyıcıları ve bağıntıları
   tanımlayın.
3. Tam olarak o ifadenin bir kanıt terimini kurun. Kalan herhangi bir
   öncül, elde edilen koşullu teoremin parçasıdır ve görünür kalmalıdır.
4. Terimi denetleyin, kaynak karşılığını koruyun ve esaslı biçimde
   değiştirilmiş sonuçların reddedildiğini doğrulayın.

Bir doğrulamayı `true` döndüren bir erişimciyle değiştirmek, sonucu
varsaymak veya `apply` adımları eklemek bu süreci tamamlamaz. Yararlı
soyut bir teorem bir arayüz üzerinde niceleme yapabilir, ancak bunu
somut bir modele uygulamak yine de o arayüzün koşullarının sağlanmasını
gerektirir.

## `core.math` içinde sağlanan taşıyıcı protokolleri {#carrier-protocols-shipped-in-core-math}

`core.math.s_definable.class_s_s`, `core.math.absolute_layer`,
`core.math.strata` ve `core.math.diakrisis_primitive` gibi modüller
taşıyıcı arayüzleri sağlar. Bunların adları ve Boole erişimcileri
ilgili matematiksel sonuçları sertifikalandırmaz. Örneğin, negatif
olmayan bir kapanım-derinliği alanı, temsil ve kapanım kanıtları olmadan
anlamsal bir kapanım sınıfına üyeliği kanıtlamaz.

## Toplayıcı `theorem` bildirimleri {#aggregator-theorem-declarations}

Adlandırılmış sonuçları birleştirmek, uygulamalarının tam türlerini ve
öncüllerini denetlemeyi gerektirir. Bir `apply` grafiğindeki her
bağımlılığı çözümlemek yararlıdır, ancak toplu sonucu kanıtlamaz. Aynı
kural, bazı bağımlılıklar zaten geçerli yerel sertifikalara sahip
olduğunda da geçerlidir: yargıları toplu kanıt tarafından kullanılan
ifadelerle eşleşmelidir.

## İlgili yüzeyler {#related-surfaces}

- [Kanıt dışa aktarma](./proof-export.md): kabul edilen biçimler ve kaynak bağlantılı sertifikasyon.
- [Çerçeve aksiyomları](./framework-axioms.md): açık güven envanteri.
- [Çekirdek modül haritası](./kernel-module-map.md): denetleyiciler ve tanılama modülleri.
- [Denetim protokolü](../architecture-types/audit-protocol.md): kapı başına kanıt ve çıkış davranışı.

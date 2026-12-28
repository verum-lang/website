---
sidebar_position: 7
title: Çerçeve Aksiyomları
description: "Dış matematiksel sonuçların açık atıfla güvenilir aksiyomlar olarak varsayılması ve ortaya çıkan güven sınırının verum audit --framework-axioms ile listelenmesi."
locale: "tr"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/tr/docs/verification/framework-axioms"
---

# Çerçeve Aksiyomları {#framework-axioms}

> Bazı teoremler matematiğin geri kalanından gelir. Verum bunları
> aksiyom olarak varsaymanıza olanak tanırken güven sınırını
> **kesinlikle açık** tutar — bir kanıtın dayandığı her dış sonuç
> `verum audit --framework-axioms` ve `verum audit --coord` çıktılarında
> adıyla ve atfıyla yer alır.

## Hızlı başlangıç {#quick-start}

Alan varsayımlarını denetlenmemiş aksiyomlar olarak gizlemek yerine `requires` yan tümcelerinde açık tutun:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Çerçeve aksiyomları neden vardır {#why-framework-axioms-exist}

Her teorem ilk ilkelerden yeniden kanıtlanamaz ve kanıtlanmamalıdır da.

- **HTT 6.2.2.7** (Lurie'nin *Higher Topos Theory* eseri), küçük bir
  ∞-site üzerindeki demetlerin ∞-kategorisinin bir ∞-topos olduğunu
  belirtir. Hiçbir kanıt yardımcısında HTT'nin mekanize edilmiş bir
  kanıtı yoktur.
- **Connes 2008 aksiyomu (vii)** (Connes–Chamseddine spektral üçlü
  yeniden yapılandırma teoremindeki birinci dereceden koşul), iyi
  bilinen 7 aksiyomluk bir pakettir; çevresindeki yeniden yapılandırma
  kanıtını da kimse mekanize etmemiştir.
- **Petz 1996**, matris uzayları üzerindeki monoton metrikleri
  sınıflandırır — yine bilinen ancak mekanize edilmemiş bir sonuçtur.

Bu tür her sonuç çıplak tip kuramından yeniden kanıtlanana kadar
ilerlemeyi reddetmek, oyuncak olmayan fizik/matematik biçimselleştirmelerini
olanaksız kılardı. Sonuçların kanıta yerel olduğunu varsaymak ise
güven sınırını dış denetçiler için görünmez hale getirirdi.

Verum'un çözümü türlendirilmiş bir özniteliktir: **bağımlılığı açıkça,
aksiyom üzerinde, kontrol edebileceğiniz bir atıfla bildirin.**

## Çerçeve aksiyomu bildirme {#declaring-a-framework-axiom}

Sözdizimi, bir `axiom` (veya dış bir sonuca geçişli olarak bağımlı
biçimde işaretlemek istediğiniz herhangi bir `theorem` / `lemma` /
`corollary`) üzerindeki olağan bir özniteliktir:

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

İki argüman, her zaman bu sırayla:

1. Bir **çerçeve tanımlayıcısı** — kısa, makine tarafından okunabilir, `snake_case`.
   Kural: çerçevenin tam aksiyom paketinin bulunduğu `core/math/frameworks/<name>.vr`
   altındaki dosyayla eşleşmelidir. Standart kütüphane on bir kanonik
   paket sağlar; sağdaki sütun her birindeki aksiyom sayısını listeler:

   | Tanımlayıcı               | Kaynak                                                    | Stdlib dosyası                                       | Aksiyomlar |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-----------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7          |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5          |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Teorem 1.1                    | `core/math/frameworks/connes_reconstruction.vr`      | 8          |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4          |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8          |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4          |
   | `diakrisis`               | Diakrisis temel teoremleri (108.T α/ε ikililik çekirdeği) | `core/math/frameworks/diakrisis.vr`                  | 5          |
   | `diakrisis_acts`          | Diakrisis Eylemler listesi (Articulation Calculus eylemleri) | `core/math/frameworks/diakrisis_acts.vr`             | 16         |
   | `diakrisis_biadjunction`  | Diakrisis ikili eşlenik teoremleri                        | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2          |
   | `diakrisis_extensions`    | Diakrisis temel genişlemeleri                             | `core/math/frameworks/diakrisis_extensions.vr`       | 4          |
   | `diakrisis_stack_model`   | Diakrisis yığın-modeli teoremleri                         | `core/math/frameworks/diakrisis_stack_model.vr`      | 5          |

   Standart kütüphane, çok modüllü çerçeve paketlerinin (`owl2_fs/`, `msfs/`
   ve `bounded_arithmetic/`) yanında `core/math/frameworks/` altında **11 tek
   dosyalı çerçeve genelinde 68 çerçeve aksiyomu** (artı
   `core/math/frameworks/registry.vr` içinde 2 aksiyom) sağlar.
   Yeni bir çerçeve eklemek, `core/math/frameworks/` içine yeni bir dosya
   bırakmaktan ve kanıtlardan ona atıfta bulunmaktan ibarettir. Denetim CLI'ı
   bunları otomatik olarak keşfeder; `verum audit --framework-axioms` tam
   envanteri listeler.

   Her stdlib dosyası ortak bir yapıyı izler:

   - aksiyomların hakkında konuştuğu en küçük cebirsel veriye tanıklık eden
     bir taşıyıcı protokol (ör. `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`);
   - kaynak çalışmadaki adlandırılmış her teorem için bir
     `@framework(name, "citation")` aksiyomu;
   - aşağı akış `apply` tabanlı kanıtların bunları gerçekten tüketebilmesi
     için her teoremin önkoşulunu ve sonucunu taşıyan `requires` /
     `ensures` yan tümceleri.

2. Bir **atıf** — serbest biçimli bir dize değişmezi. Bir denetçinin tam
   sonucu bulabilmesi için yeterince belirgin olun: bölüm numarası, teorem
   numarası, aksiyom adı, sayfa referansı. Stdlib ile birlikte gelen her
   aksiyom `"<short-ref> (<short-description>)"` kalıbını izler; ör.
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Öznitelik, genel öznitelik üretimi
`identifier , [ '(' , attribute_args , ')' ]` üzerinden dilbilgisi açısından
geçerlidir (bkz. [Dilbilgisi başvurusu — Görünürlük ve öznitelikler](../reference/grammar-ebnf.md#2-2-visibility-and-attributes))
ve `verum_ast::attr::FrameworkAttr` tarafından türlendirilir. Hatalı
biçimlendirilmiş bir `@framework(...)` (yanlış argüman sayısı, dize olmayan
atıf), sessizce kabul edilen bir durum değil, raporlanabilir bir kullanıcı
hatasıdır.

## Güven sınırını listeleme {#enumerating-the-trusted-boundary}

Bir kanıt derlemini yayımlamadan, denetlemeden veya aşağı akış kullanıma
sunmadan önce her denetçi, dayandığı dış sonuçların tam kümesini görmek
ister. Verum bu kümeyi talep üzerine üretir:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- Araç, proje kökü altındaki her `.vr` dosyasını tarar; `target/`, gizli
  dizinler ve `node_modules/` dizinlerini atlar.
- `axiom`, `theorem`, `lemma` ve `corollary` bildirimleri üzerindeki tüm
  işaretçiler toplanır.
- Hem `Item.attributes` hem de `{Theorem,Axiom}Decl.attributes` taranır;
  bu nedenle öznitelik yerleşimi (anahtar sözcüğün dışı veya bildirimin
  içi) görünürlüğü etkilemez.
- Hatalı biçimlendirilmiş `@framework(...)` öznitelikleri komutun sıfır
  olmayan bir çıkış koduyla sonlanmasına neden olur; böylece CI "gizli
  aksiyom yok" kuralıyla kapı koyabilir:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Dışa aktarım ve sertifika sınırları {#export-and-certificate-boundaries}

`verum export` şu anda yalnızca iki hedefi etkinleştirir: `--to typed-ir`
(sürümlü türlendirilmiş AST) ve `--to owl2-fs` (OWL 2 İşlevsel Biçim
Sözdizimi). Dış kanıt hedefleri (`coq`, `lean`, `dedukti`, `agda` ve
`metamath`) herhangi bir çıktı yazılmadan önce çıkış kodu `106` ile
hata durumunda güvenli kapanarak (fail-closed) reddedilir ve `isabelle`
tanınan bir CLI hedefi değildir. Kesin ret politikası ve kabul ölçütleri
için [Kanıt dışa aktarımı](./proof-export.md) sayfasına bakın.

`verum export --to owl2-fs --with-provenance` ile bir OWL 2 ontolojisi
dışa aktarıldığında, eşlik eden `<output>.provenance.json` yan dosyası her
bildirimin `framework_name` ve `framework_citation` bilgilerini atıf meta
verisi olarak kaydeder (yeniden oynatılan bir kanıt sertifikası olarak
değil). En küçük yerel sertifika kalkülüsünde (`.vproof` / `verum-native/1`)
bir çerçeve aksiyomu kurucusu yoktur — varsayılan her öncül kapalı yargıda
açıkça belirtilmeli veya ayrı bir profil altında denetlenmelidir.

## Katmanlı teorem etiketleri {#stratified-theorem-tags}

*Kesin*, *çerçeve-koşullu* ve *katmanlı* teoremleri ayırt eden derlemler
için iş akışı şöyledir:

1. Kesin çekirdeğe ait bir teoremin kendi üzerinde `@framework` bulunmaz ve
   yalnızca `@framework` ile işaretlenmiş aksiyomlara dayanır. Kanıt, atıf
   yapılan sonuçlar kadar güçlüdür.
2. Çerçeve-koşullu bir teorem kendi `@framework` işaretçisini taşır;
   böylece tüketiciler teoremin X'e koşullu olduğunu hemen görür.
3. Katmanlı bir teorem ilgili tüm işaretçileri listeler ve denetim
   çıktısı katmanlamayı basit bir `grep` işlemine indirger.

Kural: Her teoremin güvenilir tabanı herhangi bir denetçi için saniyeler
içinde görünürdür ve köken bilgisi asla sızmaz.

## Güvenilir çekirdekle etkileşim {#interaction-with-the-trusted-kernel}

Yerel adlandırılmış-terim denetleyicisinde `infer`, bir `CoreTerm::Axiom`
terimini sağlanan `AxiomRegistry` içinde ada göre çözümler. Başarılı bir
arama, kayıt defterinde saklanan türü döndürür. Bilinmeyen bir ad
başarısız olur. Hem geçerli teorem hem de kayıtlı aksiyom koordinatlara
sahip olduğunda, denetleyici koordinat politikasını da uygular. Bu
kullanımın yetkisi kayıtlı bildirimden gelir. Bir atıf, bir varsayımın
kökenini kaydeder.
[Denetim API'leri](../architecture/verification-pipeline.md#checking-apis)

## IOU aksiyom kayıt defteri — çekirdek-kuralı güven genişlemesi {#the-iou-axiom-registry-kernel-rule-trust-extension}

`@framework` ile işaretlenen kullanıcı bildirimleri bir kanıt tarafından
yapılan varsayımları kaydeder. Çekirdek-kuralı envanteri, hangi çıkarım
kurallarının soyut bir şemaya sahip olduğunu ve bu kurallar için hangi
yükümlülüklerin açık kaldığını tanımlar.
Dışa aktarıcı, `verum_kernel::soundness` içindeki `canonical_rules()`
işlevini okur.

| Durum | Envanterin kaydettiği bilgi |
|---|---|
| `Proved` | Dışa aktarılan türlendirme bağıntısı üzerinde yerel bir kural-şeması türetimi. |
| `UnverifiedFrameworkReference` | `lemma_path`, `framework` ve `citation` içeren bir yukarı akış referansı. Uygulamaya uygulanabilirliği açık kalır. |
| `Admitted` | Açıkça çözülmemiş bir kural yükümlülüğü ve nedeni. Dışa aktarıcı teoremi atlar. Adlandırılmış IOU envanteri `iou_axiom_specs()` üzerinden kullanılabilir. |
| `Unsupported` | Yürütülebilir bir ret veya yerel kuralı olmayan bir çıkarım. |
| `ModelUnavailable` | Gerekli kanıtı dışa aktarımda bulunmayan bir yerel yargı. |

Örneğin, referanslara sahip yedi bağımlı işlev ve çift kuralının Lean ve
Coq modellerinde kurucu kanıtları vardır. Bu kuruculardan birinin
uygulanması bildirilen şemayı kanıtlar. Atıf yapılan yukarı akış sonucunu
somut denetleyici için içe aktarmak ve örneklemek ayrı bir kanıt gerektirir.
`K_FwAx` ise `ModelUnavailable` durumundadır; çünkü dışa aktarımda yerel
denetleyici tarafından kullanılan yetkili kayıt defteri araması ve koordinat
politikası bulunmaz.

### `--trust-extension-report` denetimi {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json`, kural
sınıflandırmalarını, referansları ve nedenleri listeler. 38 girdi;
`Proved` olarak sınıflandırılan 21 kuralı, doğrulanmamış yedi referansı,
desteklenmeyen beş kuralı ve model dışındaki beş yerel yargıyı içerir.
Açık `Admitted` sayısı ve adlandırılmış IOU listesinin her ikisi de
sıfırdır. Bu iki sayı yalnızca bu mekanizma üzerinden kaydedilen açık
varsayımları kapsar. Dış kanıt yeniden oynatma her arka uç için farklı
bir kapsama sahiptir. [Dış kanıtlayıcı doğrulaması](../architecture/external-prover-verification.md)

## Çözümlü örnek — iki kanıt sistemini birleştirme {#worked-example-bridging-two-proof-systems}

```verum
// Dosya: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// HTT anlamında bir Grothendieck site yapısı.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// HTT 6.2.2.7 aksiyomu — ana sonuç.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Aksiyomu tüketen bir teorem. Kendisi @framework ile işaretlenmemiştir —
/// kayıtlı aksiyom *modülo* Verum içinde kesindir ve geçişli bağımlılık
/// `verum audit --framework-axioms` tarafından görünür kılınır.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

Bu dosya üzerinde `verum audit --framework-axioms` şunu yazdırır:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— dış bir denetçinin `bures_topology_is_topos` sonucunu geçerli kabul
etmeden önce gereksinim duyduğu tam güven sınırı bilgisi budur.

## Ayrıca bkz. {#see-also}

- **[Kademeli doğrulama](/tr/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — özniteliği 13 stratejili yelpaze bağlamında tanıtan bölüm.
- **[Mimari → güvenilir çekirdek](/tr/docs/architecture/verification-pipeline#trusted-kernel)**
  — `AxiomRegistry::register` işlevinin LCF denetim döngüsüne nasıl bağlandığı.
- **[Sözleşmeler](/tr/docs/verification/contracts)** — aksiyom bildirimleri
  tarafından kullanılan `requires` / `ensures` sözdizimi.
- **[Kanıtlar](/tr/docs/verification/proofs)** — taktik betikleri içinde
  `apply` aracılığıyla aksiyom uygulama.

---
sidebar_position: 12
title: Üç Çekirdekli Diferansiyel Doğrulama
description: "Kanonik 24 sertifikalık batarya üzerinde N-yönlü uzlaşı kapısı: Yuva A (proof_checker iki yönlü + WHNF), Yuva B (proof_checker_nbe Değerlendirmeyle Normalleştirme), Yuva C (kernel_v0 bildirim tabanlı doğrulayıcı). İki terim denetleme algoritması ve doğrudan denetleyici ilke sarmalayıcısı sertifika bazında karşılaştırılır; uyuşmazlık denetimi başarısız kılar."
locale: "tr"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "de39b92c1c53c450"
slug: "/tr/docs/architecture/three-kernel-differential"
---

# Üç Çekirdekli Diferansiyel Doğrulama {#three-kernel-differential}

> Durum: yük taşıyıcı CI kapısı. 24 sertifikalık kanonik batarya her
> sürümde kayıtlı üç süreç içi doğrulama yuvasından geçirilir;
> ikili karar uyuşmazlığı denetimi başarısız kılar.

## Hızlı başlangıç {#quick-start}

Üç diferansiyel çekirdeğin tamamının tekdüze biçimde denetlediği temiz bir dağılma aritmetik özdeşliğini doğrulayın:

```verum
/// Distributive identity verified uniformly by the differential kernel battery.
theorem mul_two_as_add(n: Int)
    requires n >= -10000 && n <= 10000
    ensures n * 2 == n + n
{
    proof by auto
}

fn main() {
    assert_eq(21 * 2, 21 + 21);
    print(f"three-kernel differential ok: 21 * 2 = {21 * 2}");
}
```

## 1. Bu kapı neden vardır {#1-why-this-gate-exists}

Çekirdek şema denetimi 38 kuralı envanterler. Dış yeniden oynatma,
seçilen her kanıtlayıcı tarafından kodlanan alt kümeyi denetler. [Dış kanıtlayıcı doğrulaması](./external-prover-verification.md)

Diferansiyel Lean denetleyici kapısı ise **çalışma zamanı çekirdek
kararlarını diller arası bağımsız bir Lean yeniden uygulamasına karşı**
denetler ([differential-lean-checker](./differential-lean-checker.md)).

Bunların hiçbiri şu soruyu denetlemez:

> *Birden fazla süreç içi çekirdek uygulaması birbirleriyle tutarlı
> mıdır?*

Güvenilir taban (`crates/verum_proof/src/proof_checker.rs`,
`verum_kernel` tarafından yeniden dışa aktarılır, bkz. [Çekirdek Güven Sınırları](./trusted-kernel.md)),
açık ikame + WHNF ile iki yönlü tür denetimi yapar.
Kayıt defteri ayrıca iki doğrulama yuvası daha içerir:

* **`proof_checker_nbe.rs`** (`crates/verum_proof/src/proof_checker_nbe.rs`) —
  Değerlendirmeyle Normalleştirme (Normalisation by Evaluation). Kapanım
  tabanlı anlamsal değerlendirme + seviye indeksli alıntılama. Farklı
  algoritma; aynı girdi/çıktı ilişkisi.
* **`kernel_v0` bildirim doğrulayıcısı** — güvenilir tabanın yapısal
  kararına dayanır, ardından **ortogonal** üst-sağlamlık (meta-soundness)
  denetimleri gerçekleştirir: her `kernel_v0` kuralı denetim açısından
  temiz olmalıdır, üst-sağlamlık ayak izi `ZFC + 2 strongly-inaccessibles`
  içine sığmalıdır ve kural başına her katı içsel (strict-intrinsic)
  kanonik kayıt defteri üzerinden olumlu şekilde dağıtılmalıdır.

Yuva B, değerlendirme algoritması farklı olduğu için Yuva A'daki terim
denetleme kusurlarını ortaya çıkarabilir. Yuva C ise Yuva A'yı çağırır
ve ardından ilke denetimleri ekler; bu çağrıdaki her terim kararını
paylaşır. Dolayısıyla üç yuva arasındaki uzlaşı, üç bağımsız türetme
anlamına gelmez. Terim algoritmaları ayrıca sözdizimini ve evren
seviyesi yardımcılarını paylaşır.

Bu tasarımın ortaya çıkardığı temsili hata sınıfı için
[§4](#4-bug-class-this-gate-is-designed-to-catch) bölümüne bakın.

## 2. Üç çekirdek {#2-the-three-kernels}

| Yuva | Algoritma |
|------|-----------|
| **A** | Açık ikame + WHNF ile iki yönlü tür denetimi (`proof_checker.rs`). Güvenilir taban. |
| **B** | Kapanımlar + seviye indeksli alıntılama ile Değerlendirmeyle Normalleştirme (`proof_checker_nbe.rs`). Yuva A'dan yapısal olarak farklıdır. |
| **C** | Bildirim tabanlı üst-sağlamlık doğrulayıcısı (`kernel_v0`). Yuva A'nın yapısal kararına dayanır, ardından önyükleme kuralı kayıt defterini dolaşarak denetim temizliği + üst-sağlamlık ayak izi + katı içsel dağıtımını doğrular. |

Varsayılan `KernelRegistry` üçünü de kaydeder. Yeni bir yuva,
karşılaştırmaya anlamlı bir şekilde katılabilmeden önce kalkülüsünü,
güven bağımlılıklarını ve tamamlanma davranışını belirtmelidir.

## 3. Kanonik batarya {#3-the-canonical-battery}

Tek bir 24 sertifikalık kütüphane — kanonik batarya kayıt defteri —
**her** çekirdek-diferansiyel denetimi için doğruluk kaynağıdır.
Hem bu kapı hem de `--differential-lean-checker` bunu tüketir; ilki
onu Yuva A / B / C üzerinden, ikincisi ise Rust çekirdeği + Lean
ReferenceChecker yürütülebilir dosyası üzerinden çalıştırır. Tek
batarya, iki kapı, tamamlayıcı kapsam.

Batarya şunları kapsar:

| Bölüm | Sertifika Kimlikleri | Çalıştırılan çekirdek kuralları |
|---------|----------|------------------------|
| Evren oluşumu | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + evren kulesi tepe sınırı |
| Değişken arama | `var0-empty-ctx-fails` | T-Var (negatif) |
| Özdeşlik | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Çok biçimli özdeşlik | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (derinlik 2) |
| Pi oluşumu | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Uygulama | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Evren taşması sınırı | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX)` reddi + kule tepesi kaçış kapağı |
| İddia edilen tür doğrulaması | `defect-4-claimed-is-value` | `claimed_type` kendisi bir tür olmalıdır |
| Sabit işlev | `const-fn` | T-Lam-Intro derinlik 2 |
| Derin bağlayıcı | `deep-var` | T-Var derinlik 3 |
| η-indirgemesi | `eta-via-id-application` | η üzerinden T-Conv |
| Tür uyuşmazlığı | `id-claimed-as-universe` | T-Conv (negatif) |

Toplam: 24 sertifika. Yeni bir girdi eklemek her çekirdek için bir
gerilemeyi sabitler — sertifika otomatik olarak Yuva A / B / C ve
Lean ReferenceChecker üzerinden akar.

## 4. Bu kapının yakalamak için tasarlandığı hata sınıfı {#4-bug-class-this-gate-is-designed-to-catch}

Diferansiyel örüntü, yalnızca yapısal olarak farklı iki çekirdeğin aynı
girdide uyuşmadığı zaman görünür olan algoritmik hataları yakalar.
Kapının yakaladığı iki temsili vaka:

1. **Kule tepesinde evren taşması.** NbE çekirdeği (Yuva B), `Term::Universe(n)`
   kolu saf `n + 1` aritmetiği kullandığı ve sürüm derlemelerinde 0'a
   sarıldığı için `Universe(u32::MAX) : Universe(0)` ifadesini kabul
   ederken iki yönlü çekirdek (Yuva A) doğru şekilde reddetti. Her iki
   çekirdek de artık `Level::checked_succ` üzerinden yönlendiriliyor ve
   somut taşıyıcı `u32::MAX` değerine ulaştığında `None` (→ `UniverseOverflow`)
   döndürüyor. Sembolik taşıyıcılar (`Var`/`Succ`/`Max`) sınırsızdır, bu
   nedenle taşma yapı gereği imkansızdır.

2. **İşlev olmayan baş üzerinde uygulama.** NbE çekirdeği, `apply_value`
   geri dönüşü uygulamayı sessizce düşürdüğü için `App(Universe(MAX-1), x) ≡ Universe(MAX-1)`
   denkliğini kabul etti. Yuva A `NotAFunction` ile reddetti; Yuva B'nin
   sessiz çöküşü sahte bir kabul verdi. `Neutral::NStuck(Box<Value>)`
   eklenerek düzeltildi: işlev olmayan başlar `NApp(NStuck(f), x)` olarak
   sarmalanır, böylece `def_eq` uygulamayı yapısal olarak görür ve
   `App(stuck, x)` ile yalın `stuck`'ı hiçbir zaman eşitlemez. Aynı kapı
   artık kanonik olmayan inceleme hedefleri (scrutinee) üzerinde `Fst`/`Snd`
   ve `J(_, _, scrutinee)` ifadelerini de sarmalar.

Her iki durumda da hata, NbE'nin sürüm derlemesinde sessizce
yayınlanacaktı. Diferansiyel kapı, kanonik bataryaya karşı ilk
çalıştırmada bunları yakaladı; her iki uç durum da artık sabitlenmiş
gerileme testleri + özellik-bulanıklaştırma (property-fuzz) değişmezleridir.

## 5. Yerel olarak çalıştırma {#5-running-locally}

```bash
# Varsayılan — üç çekirdeğin tümünü çalıştırır, sertifika başına karar matrisini yazdırır.
verum audit --differential-kernel

# Makine tüketimi için JSON çıktısı. Rapor
# target/audit-reports/differential-kernel.json konumuna yazılır.
verum audit --differential-kernel --format json
```

Dış bağımlılık yoktur — üç çekirdeğin tamamı Rust içinde süreç içi
olarak yürütülür.

## 6. CI bağlantısı {#6-wiring-in-ci}

`verum audit --bundle` (şemsiye denetim) parçasıdır.

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

CI başarısızlık modu: rapor, hangi çekirdeklerin kabul edip hangilerinin
reddettiğiyle birlikte her uyuşmayan sertifikayı sıralar. Hata ayıklama
incelemesi:

1. `crates/verum_kernel/src/canonical_battery.rs` dosyasından sertifikanın
   `term` ve `claimed_type` değerlerini okuyun.
2. Uyuşmayan çekirdekleri bağımsız olarak adımlayın. Her çekirdeğin kendi
   `verify` giriş noktası vardır; başarısız indirgeme adımını işaretleyin.
3. `crates/verum_kernel/src/proof_tree.rs` ve `crates/verum_proof/src/proof_checker.rs`
   içindeki tür atama kurallarına göre *yanlış* kararı üreten çekirdek
   hatalıdır.

## 7. Bakım {#7-maintenance}

Kanonik bataryaya **bir sertifika eklerken**:

1. `crates/verum_kernel/src/canonical_battery.rs` içindeki `canonical_battery()`
   işlevine bir `CanonicalCert::accept(id, term, claimed_type)` (veya
   `::reject(...)`) ekleyin. Her sertifika beklenen sonucunu
   `expected_outcome: ReplayOutcome` alanı (`ReplayOutcome::Accepted`,
   `ReplayOutcome::Rejected`, vb.) üzerinden taşır; bu nedenle uyumlu
   tutulması gereken paralel bir karar tablosu yoktur.
2. Birleştirme öncesinde `verum audit --differential-kernel` ve
   `verum audit --differential-lean-checker` komutlarını çalıştırın. Her
   iki kapı da oybirliği uzlaşısına varmalı ve çekirdek başına akıl
   sağlığı testleri `cert.expected_outcome` ile uyuşmalıdır.

**Bir çekirdek uyuşmazlığı bulduğunuzda**:

1. *Hangi* yuvanın uyuşmadığını görmek için raporu inceleyin.
2. Yuva A'nın kararını tür atama kurallarıyla çapraz denetleyin — Yuva A
   güvenilir tabandır, dolayısıyla tür atama kurallarının kendisi
   değişmedikçe doğru olmalıdır.
3. Hatalı davranan yuvayı düzeltin ve kusur sınıfını kanonik batarya
   yorumlarında ve çekirdek birim testlerinde belgeleyin.
4. Uyuşmazlığın oybirliğine döndüğünü doğrulayın.

## 8. Çapraz başvurular {#8-cross-references}

- [Çekirdek Güven Sınırları](./trusted-kernel.md) — Yuva A.
- [Diferansiyel Lean Denetleyicisi](./differential-lean-checker.md) —
  diller arası tamamlayıcı (aynı kanonik batarya üzerinde güvenilir taban
  çekirdeği ↔ Lean ReferenceChecker).
- Dışa aktarılan kural şemalarının arka uç bazında kapsamı için bkz. [Dış kanıtlayıcı doğrulaması](./external-prover-verification.md).
- [`verum audit` CLI yüzeyi](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tam denetim bayrağı tablosu.

---
sidebar_position: 6
title: "kernel_v0 — Verum'un önyükleme üst-kuramı"
description: "Verum tarafındaki önyükleme kuralı açıklamaları, manifestosu ve denetim politikası ile çalıştırılabilir kendi kendini barındıran bir denetleyici arasındaki sınır."
slug: "/tr/docs/verification/kernel-v0"
locale: "tr"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — Verum'un önyükleme üst-kuramı {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0`, ana bilgisayar uygulamasındaki güvenilir-taban kanıt terimi
denetleyicisinin **Verum dili** yansımasıdır. `core/verify/kernel_v0/` konumunda
bulunur ve önyükleme manifestosu ile denetimleri tarafından kullanılan, elle
denetlenebilir 10 kurallı bir kural açıklaması sunar. Varlığı, diğer tüm
çekirdek kurallarını veya kendi kendini barındıran bir denetleme uygulamasını
tesis etmez.

Mimari hedef, doğrulanabilir bir önyükleme zincirine sahip çalıştırılabilir bir
Verum denetleyicisidir. Mevcut kayıt defteri yuvası bir Rust sarmalayıcısıdır:
doğrudan denetleyiciyi çağırır ve ardından kural manifestolarını ve politikayı
inceler. Kendi kendini barındırma, ek bir uygulama ve bir derleme güveni
argümanı gerektirir.

Üç kural katmanlı mimari için
[Güvenilir çekirdek](./trusted-kernel.md) belgesine bakın. Üçüncü algoritmik yuva
olarak `kernel_v0` dahil üç çekirdekli diferansiyel testler için
[Üç çekirdekli mimari](./two-kernel-architecture.md) belgesine bakın.

## Hızlı başlangıç {#quick-start}

Çekirdek güven sınırı altında temiz biçimde denetlenen en küçük bir sıra koruma lemmasını doğrulayın:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. Mimari tablo {#1-the-architectural-picture}

```text
Verum tarafı kural açıklamaları → önyükleme manifestosu ve atıflar
                                           ↓
.vproof → doğrudan Certificate::verify → manifesto/politika denetimleri
                                           ↓
                              kernel_v0 kayıt-defteri-yuvası kararı
```

Manifesto kuralları yapısal olarak boşaltılmış, bir çerçeveye atfedilmiş
veya bekleyen bir yükümlülük taşıyan kurallar olarak sınıflandırır. Boş bir
bekleyen-IOU listesi bu sınıflandırmanın bir özelliğidir. Atfedilen her sonucun
yerel bir kanıt olarak yeniden oynatıldığı veya uygulamanın sağlamlığının bu
listeden çıktığı anlamına gelmez.

## 2. 10 minimal kural {#2-the-10-minimal-rules}

| Kural | Dosya | Durum | Açıklama |
|------|------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | Bağlamda değişken arama: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — düzey ifadeleri (`Concrete`/`Var`/`Succ`/`Max`) üzerinde çok biçimli evren katmanlaşması |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Π-türü oluşumu: `U(max(n,m))` içinde `(A:U(n)) → (B:U(m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | λ girişi: bağlayıcı altındaki gövde türü Π türünü verir |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Uygulama elemesi + ikame |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | β-indirgemesi `(λx.M) N ⤳ M[N/x]` tür koruyucudur |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | `x ∉ FV(f)` olduğunda η-eşdeğerliği `λx.(f x) ≡ f` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Alt türleme (evren kümülatifliği) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Temel-farkındalıklı aksiyom kabulü (yalnızca Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Pozitiflik denetimi (Berardi 1998 — pozitif olmayan ⇒ ⊥) |

On kurallı önyükleme manifestosu kendi `DischargeStatus` değerini kullanır.
Dört kuralı yapısal olarak boşaltılmış, altı kuralı ise `DischargedByFramework`
olarak sınıflandırır. Bu etiket bir atıfı kaydeder. Ayrı çekirdek-kuralı şema
envanteri, doğrulanmamış atıflar için `UnverifiedFrameworkReference` kullanır
ve eksik model yargılarını açıkça izler.
[Çerçeve aksiyomları](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

`verum audit --kernel-v0-roster` denetim kapısı manifestoyu dolaşır ve her
kuralın karşılık gelen `.vr` dosyasına sahip olduğunu doğrular. Manifesto ile
dosya sistemi arasındaki sapma bir derleme hatasıdır.

## 3. Güven tabanı — denetçinin okudukları {#3-trust-base-what-the-auditor-reads}

Güvenilir taban bir denetçinin baştan sona okuyabileceği kadar küçüktür:

| Bileşen | Güven katkısı |
|---|---|
| `proof_checker` modülü | genişletilmiş-CoC denetleyicisi (Π/Σ/Id, birinci basamak indisli tümevarımlılar ve evren çok biçimliliğiyle saydam yerel tanımlar) — 17 kural, çift yönlü `infer` + `check` |
| `kernel_v0/` Verum kaynağı | elle denetlenebilir 10 kurallı yansıma; kural başına bir dosya ve sağlamlık lemmaları |
| Manifesto doğrulayıcısı | yapısal tür denetimi + manifesto denetim temizliği + üst-sağlamlık ayak izi + kural başına kesin içkin dağıtım |

Verum tarafındaki açıklamalar yargıları ve yükümlülükleri dil içinde
incelenebilir kılar. Tam bir kendi kendini barındırma iddiası ayrıca
denetleyicinin çalıştırılmasını, derleyicisi boyunca korunmasını ve açık bir
önyükleme güven zincirini gerektirir. Yalnızca uygulama dilini değiştirmek bu
yükümlülükleri yerine getirmez.

## 4. Diferansiyel çekirdek rolü {#4-the-differential-kernel-role}

`kernel_v0`, `verum audit --differential-kernel` içinde **üçüncü yuvadır**:

| Yuva | Uygulama | Durum |
|------|----------------|--------|
| 1 | `proof_checker` (Algoritma A — çift yönlü + WHNF) | etkin |
| 2 | `proof_checker_nbe` (Algoritma B — NbE) | etkin |
| 3 | `KernelV0Kernel` (Algoritma C — Verum kaynaklı `kernel_v0/` manifestosunu tüketen manifesto güdümlü doğrulayıcı) | etkin |

Diferansiyel kapının değişmezi güçlenir: her sertifika seçilen kayıt
defteri yuvaları arasında karşılaştırılır. Üçüncü yuva birinciye bağlıdır;
uyuşmazlıklar hem terim denetimi hem de politika sonuçlarının incelenmesini
gerektirir.

## 5. Dosya düzeni {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← mimari genel bakış
├── mod.vr                    ← modül toplayıcısı
├── core_term.vr              ← CoreTerm tümevarımsalı (proof_checker::Term yansıması)
├── context.vr                ← Context (de Bruijn indeksli tür yığını)
├── judgment.vr               ← Γ ⊢ t : T yargısı (iyi türlenmişlik)
├── soundness.vr              ← üst düzey sağlamlık lemması
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← lemma genel bakışı
    ├── mod.vr                ← lemma toplayıcısı
    ├── beta.vr               ← β-birleşim (Newman lemması)
    ├── eta.vr                ← η-birleşim
    ├── sub.vr                ← alt türleme yansıma/geçişlilik
    ├── subst.vr              ← ikame lemması
    └── cartesian.vr          ← bağlamların Kartezyen kapanışı
```

Her dosya elle okunabilir Verum kaynağıdır.

## 6. Kural başına ayrıntı düzeyi — `K-Var` uygulamalı örneği {#6-per-rule-verbosity-k-var-worked-example}

Temsili bir dosya (`rules/k_var.vr`) şunları içerir:

- Yargı: iyi biçimlendirilmiş bir bağlam için `Γ ⊢ Var(n) : Γ[n]`.
- `introduce_var` Verum kodlaması (`judgment.vr` içinde tanımlanır ve
  `rules/k_var.vr` tarafından yeniden dışa aktarılır); arama başarılı
  olduğunda bir değişken türetmesi, aksi halde `None` içeren
  `Maybe<Derivation>` döndürür.
- `@verify(formal)` ve `@kernel_discharge("kernel_var_strict")` ile
  ek açıklamalı ve `proof by auto;` aracılığıyla boşaltılan
  `k_var_sound` aritmetik indeks-sınırları sağlamlık teoremi
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`).

10 kural dosyasının her biri aynı yapıya sahiptir — yargı + kodlama +
lemma + boşaltım veya kabul. Denetçiler dosyayı dış bağımlılık olmadan
baştan sona okur.

## 7. Önyükleme listesini okuma {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json`, her manifesto girdisinin
kural adını, lemma sembolünü, kaynak dosyasını ve önyükleme durumunu
listeler. `discharged_by_framework` olarak sınıflandırılan satırlar ayrıca
yerel lemma yolunu, çerçeve tanımlayıcısını ve yukarı akış atıfını içerir.
Denetim, listeyi kaynak dosyalara karşı denetler. Atfedilen kanıtı ve
önyükleme kuralıyla örtüşmesini denetlemek ayrı kanıt gerektirir.

## 8. Neden ayrı bir Verum tarafı yansıması {#8-why-a-separate-verum-side-mirror}

Yansıma, hedeflenen yargıları, bağımlılıklarını ve kaynak düzeyindeki
sunumlarını açığa çıkarır. Manifesto-kayma denetimlerini destekler ve
nihai çalıştırılabilir bir Verum denetleyicisi için bir arayüz sağlar.

Mevcut diferansiyel kapı doğrudan ve NbE algoritmalarını karşılaştırır;
önyükleme yuvası doğrudan kararı yeniden kullanırken yansımanın manifestosu
üzerindeki denetimleri ekler. Bu, net bir sınıra sahip yararlı bir denetim
altyapısıdır; Verum'da halihazırda ikinci bir uygulamanın çalıştığına dair
bir kanıt değildir.

## 9. Çapraz referanslar {#9-cross-references}

- [Güvenilir çekirdek](./trusted-kernel.md) — üç katmanlı kural
  mimarisi.
- [Üç çekirdekli mimari](./two-kernel-architecture.md) — `kernel_v0`
  modülünün üçüncü algoritmik yuva (Algoritma C) olarak kayıtlı olduğu
  diferansiyel katman.
- [Yansıma kulesi](./reflection-tower.md) — çekirdeklerin üzerindeki
  üst-sağlamlık katmanı.
- [Sağlamlık kapıları](./soundness-gates.md) — yüklem düzeyinde
  biçimselleştirme.
- [Denetim protokolü](../architecture-types/audit-protocol.md) —
  `--kernel-v0-roster` ve `--soundness-iou` kapıları.

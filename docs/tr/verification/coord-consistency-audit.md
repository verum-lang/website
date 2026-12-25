---
title: "Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri"
sidebar_position: 19
description: "Verum belgeleri: Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri."
locale: "tr"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f77e6a2b6c646b53"
slug: "/tr/docs/verification/coord-consistency-audit"
---

# Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri {#coord-consistency-framework-soundness-audits}

Bu alt komutlar bildirim sözdizimini ve çerçeve üstverilerini inceler. Önermeleri
kanıtlamaz, tutarlılık kurmaz veya kanıt denetiminin yerini almaz.

| Denetim | Girdiler | Ortaya çıkardıkları |
|---|---|---|
| `verum audit --framework-soundness` | Genel aksiyom önerme sözdizimi | Sabit `true` ve bütünüyle `true` değerlerinden oluşan birleşimler |
| `verum audit --coord-consistency` | Çerçeve atıfları ve doğrulama ek açıklamaları | Kayıtlı çerçeve soyu olmayan doğrulama ek açıklamaları ve koordinat sınıflandırmaları |

Her iki komut da standart çıktıda metin ve JSON çıktısını destekler. Rapor dosyası
gerektiğinde JSON çıktısını yönlendirin. Koordinat denetimi eksik-çerçeve satırlarında
hata verir; çerçeve denetimi ise yer tutucularda hata vermeden sınıflandırmaları bildirir.

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Projedeki her `public axiom` bildirimini dolaşır ve **önermesini** (ayrıştırıcının
`AxiomDecl::proposition: Heap<Expr>` üzerinde sakladığı requires-VE-ensures birleşimi)
sınıflandırır:

| Sınıflandırma | Tanım | Anlamı |
|---|---|---|
| `sound` | önerme sabit `true` veya bütünüyle `true` değerlerinden oluşan bir birleşim değildir | Sözdizimsel bir sınıflandırmadır; doğruluk ve tutarlılık kurulmuş değildir |
| `trivial-placeholder` | önerme yalnızca `Literal::Bool(true)` (veya `true` sabitlerinden oluşan bir VE-zinciri) biçimindedir | Önerme `true` dışında bir iddia taşımaz; amaçlanan anlamını gözden geçirin |

Gerçekleme `crates/verum_cli/src/commands/audit.rs` içindeki `expr_is_trivially_true`
işlevidir. Çekirdeğin `AxiomRegistry::register` denetimlerini çağırmaz. Sabit `false` bile
önemsiz bir `true` ifadesi olmadığı için `sound` sınıflandırmasını alır; bu etiket
bir kanıt hükmü değildir.

### Örnek çıktı {#illustrative-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files, 85 axioms classified
  sound                   38
  trivial_placeholder     47

trivial-placeholder axioms (consider strengthening or promoting to @theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON şeması (v1) {#json-schema-v1}

```jsonc
{
  "schema_version": 1,
  "scanned_files": 33,
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### Yer tutucu satırlarını yorumlama {#interpreting-placeholder-rows}

Bir yer tutucu; bir tanımı, kaynak atfını veya amaçlanan güven sınırını işaretleyebilir.
Adı veya atfı ilişkili matematiksel yasayı kurmaz. Önermesi `true` olan bir işaretleyici
yalnızca `true` önermesini kanıtlar. Yasayı iddia etmeden önce gerçek önermesini belirtin
ve denetlenmiş kanıt ya da açık, gözden geçirilmiş bir varsayım sağlayın.

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

`invert_to_per_theorem` kullanarak çerçeve atıflarından ve doğrulama ek açıklamalarından
bildirim başına koordinatları toplar. Bildirilen her koordinatı atıf yapılan çerçevenin
yalın koordinatıyla karşılaştırır ve eksik atıfları sınıflandırır:

| Sınıflandırma | Tanım | Anlamı |
|---|---|---|
| `consistent` | `inferred_nu`, en yüksek atıflı çerçevenin yalın ν değeriyle eşleşir | Teoremin ν değeri yalnızca çerçeve atıflarından gelir |
| `verify-lift` | `inferred_nu`, çıkarılan çerçevenin yalın koordinatından farklıdır | Ek açıklamadan türetilen koordinat farkını bildirir; bir kanıtı denetlemez |
| `missing-framework` | Teoremde `@verify(...)` vardır ancak `@framework(...)` atfı **yoktur** | **İhlal** — teoremin iddiasının kayıtlı bir çerçeve soyu yoktur |

Üstveri denetimi, kanıt denetiminden ayrı kalır. `crates/verum_kernel/src/infer.rs`
içindeki `infer_with_full_context`, teorem koordinatını özyinelemeli türleme
yükümlülükleri boyunca taşır ve her iki koordinat da mevcut olduğunda her aksiyom
başvurusunu denetler. Saydam tanımlar kendi türlerinin ve gövdelerinin en güçlü atıf
gereksinimini korur, dolayısıyla bir takma ad bunu silemez. Ek açıklamasız aksiyomlar
ve teorem koordinatı olmayan çağıranlar bu koordinat ilkesi denetimine tabi tutulmaz;
tek başına bir denetim sınıflandırması kanıt geçerliliğini kurmaz.

### Örnek çıktı {#illustrative-output-1}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

Gezgin, herhangi bir `missing_framework` satırı bulunursa 1 çıkış koduyla sonlanır.

### Sınıflandırmaları okuma {#reading-the-classifications}

- `consistent`, bildirilen koordinatın atıf yapılan çerçevenin yalın koordinatıyla
  eşleştiği anlamına gelir. Bir teorem geçerliliği sonucu değildir.
- `verify-lift`, doğrulama stratejisiyle ilişkili bir koordinat farkını kaydeder.
  Tek başına bir ek açıklama kanıt yükümlülüklerini çözmez.
- `missing-framework`, bir bildirimin çerçeve atfı olmaksızın bir doğrulama ek
  açıklamasına sahip olduğu anlamına gelir. Bu bir soy-ilkesi ihlalidir, önermenin
  yanlış olduğunun bir gösterimi değildir.

## CI geçit kalıbı {#ci-gate-pattern}

Her iki denetim de derlem tarafındaki `Makefile` içine tümleşir:

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` herhangi bir ihlalde sıfır olmayan çıkış kodu döndürür —
`make audit-coord-consistency` derlemeyi başarısız kılar. `audit-framework-soundness`
raporu üretir ancak hata vermez (`trivial-placeholder` kümesinin bu tür işaretleyiciler
içeren bir derlemde sıfırdan farklı olması beklenir).

## İlgili yüzeyler {#related-surfaces}

* **[Kanıt dürüstlüğü denetimi](./proof-honesty.md)** — kanıt gövdesi biçimi
  sınıflandırması için `verum audit --proof-honesty` gezgini.
* **[`verum audit --coord`](./msfs-coord)** — teorem başına `(Framework, ν, τ)`
  MSFS koordinatı (bu denetimin doğruladığı alt katman).
* **[`verum audit --coherent`](./actic-dual)** — işlemsel tutarlılık
  (α-cert ⟺ ε-cert karşılığı).
* **[Güvenilir çekirdek](./trusted-kernel)** — LCF çekirdeği ve `axiom`
  modülündeki `K-FwAx` kabul geçidi.

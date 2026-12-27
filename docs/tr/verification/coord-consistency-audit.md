---
title: "Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri"
sidebar_position: 19
description: "Verum belgeleri: Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri."
locale: "tr"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/tr/docs/verification/coord-consistency-audit"
---

# Koordinat tutarlılığı + çerçeve sağlamlığı denetimleri {#coord-consistency-framework-soundness-audits}

Bu alt komutlar bildirim sözdizimini ve çerçeve üstverilerini inceler. Önermeleri
kanıtlamaz, tutarlılık kurmaz veya kanıt denetiminin yerini almaz.

| Denetim | Girdiler | Ortaya çıkardıkları |
|---|---|---|
| `verum audit --framework-soundness` | Aksiyom önerme sözdizimi ve sözleşme dürüstlüğü | Sabit `true` yer tutucuları, `requires == ensures` veya çelişkili ön koşul yankıları ve ayrıştırma hataları |
| `verum audit --coord-consistency` | Çerçeve atıfları ve doğrulama ek açıklamaları | Kayıtlı çerçeve soyu olmayan doğrulama ek açıklamaları ve koordinat sınıflandırmaları |

Her iki komut da standart çıktıda metin ve JSON çıktısını destekler. Rapor dosyası
gerektiğinde JSON çıktısını yönlendirin. Koordinat denetimi eksik-çerçeve satırlarında
hata verir; çerçeve denetimi ise ayrıştırma hatalarında hata verir (ayrıştırılamayan `.vr`
dosyaları hiçbir zaman sessizce atlanmaz) ve yer tutucularda hata vermeden aksiyom
sınıflandırmalarını bildirir.

## Hızlı başlangıç {#quick-start}

`verum audit --coord-consistency` tarafından denetlenen tutarlılık özelliklerini temsil eden geçişli bir sıra-düzeni değişmezini doğrulayın:

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

Projedeki her `axiom` bildirimini dolaşır ve `check_axiom_honesty` ile
`expr_is_trivially_true` aracılığıyla önermesini ve sözleşme yan tümcelerini
sınıflandırır:

| Sınıflandırma | JSON `totals` anahtarı | Tanım | Anlamı |
|---|---|---|---|
| `sound` | `sound` | Varsayım yankısı veya çelişkili ön koşullar içermeyen önemsiz olmayan önerme | Sözdizimsel bir sınıflandırmadır; doğruluk ve tutarlılık kurulmuş değildir |
| `trivial-placeholder` | `trivial_placeholder` | Önerme `true` (veya `true` sabitlerinden oluşan bir `&&` zinciri) biçimindedir ya da önemsiz bir sözleşme olarak işaretlenmiştir | Önerme `true` dışında bir iddia taşımaz; amaçlanan anlamını gözden geçirin |
| `tautological-echo` | `tautological_echo` | `requires == ensures` (varsayım yankısı) veya çelişkili `requires` yan tümceleri | Aksiyom sözleşme biçimi gereği boşsal olarak doğrudur; güçlendirin veya yeniden ifade edin |

Gerçekleme `crates/verum_cli/src/commands/audit.rs` içinde yer alır
(`audit_framework_soundness_with_format` ve `expr_is_trivially_true`) ve
`verum_verification::contract_honesty::check_axiom_honesty` işlevini çağırır.
Çekirdeğin `AxiomRegistry::register` denetimlerini çağırmaz. Sabit `false` bile
ne önemsiz bir `true` ifadesi ne de bir varsayım yankısı olmadığı için `sound`
sınıflandırmasını alır; bu etiket bir kanıt hükmü değildir.

### Örnek çıktı {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON şeması (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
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

`verum audit --coord --format json` çıktısında (şema 3) `frameworks[].origin` her etiketin kaynağını gösterir. Tüm başvuruların kaynağı `catalogue` ise `per_theorem[].dependency_max` başvurulardaki en büyük ν değerini dize olarak verir. `inferred_nu` en büyük değeri hesaplarken `@verify` bilgisini de kullanır. `inferred_tau` ise başvurulardaki tüm τ değerlerinin mantıksal VE işleminden elde edilir.

Tek bir başvurunun kaynağı `unregistered` veya `meta_classifier` ise `@verify` bulunsa bile üç alan da `null` olur. `--coord-consistency` her satırı yalnızca bir sayaçta sayar.

| Sınıflandırma | Tanım | Anlamı |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | Strateji en büyük değeri değiştirmez |
| `verify_lift` | `inferred_nu > dependency_max` | Strateji en büyük değeri yükseltir |
| `unclassified` | `unregistered` / `meta_classifier` | Bilgi amaçlıdır. Başvurulan etiketleri kontrol edin |
| `missing_framework` | Teoremde `@verify(...)` vardır ancak `@framework(...)` atfı **yoktur** | **İhlal** — teoremin iddiasının kayıtlı bir çerçeve soyu yoktur |

Üstveri denetimi, kanıt denetiminden ayrı kalır. `crates/verum_kernel/src/infer.rs`
içindeki `infer_with_full_context`, teorem koordinatını özyinelemeli türleme
yükümlülükleri boyunca taşır ve her iki koordinat da mevcut olduğunda her aksiyom
başvurusunu denetler. Saydam tanımlar kendi türlerinin ve gövdelerinin en güçlü atıf
gereksinimini korur, dolayısıyla bir takma ad bunu silemez. Ek açıklamasız aksiyomlar
ve teorem koordinatı olmayan çağıranlar bu koordinat ilkesi denetimine tabi tutulmaz;
tek başına bir denetim sınıflandırması kanıt geçerliliğini kurmaz.

### Örnek çıktı {#coord-consistency-output}

İki rapordan seçilmiş alanlar

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

Gezgin, herhangi bir `missing_framework` satırı bulunursa 1 çıkış koduyla sonlanır.

### Sınıflandırmaları okuma {#reading-the-classifications}

`per_theorem` içindeki her satırda `minimum_depth: null` ve `minimum_status: "unproven"` yer alır. En küçük derinliği doğrulamak için o derinlikte ortak bir tanık ve daha küçük hiçbir derinlikte böyle bir tanık bulunmadığının kanıtı gerekir.

`k` herhangi bir doğal sayı, `n` derinlik ve `w` bir Boole değeri olsun. `P(n,w) = (w = false ∨ k ≤ n)` ve `Q(n,w) = (w = true)` olarak tanımlayalım. Sıfır derinliğinde `false` P koşulunu, `true` ise Q koşulunu sağlar. Ortak tanık yalnızca `true` olabileceğinden en küçük ortak derinlik `k` olur. Bu sonuç `k = 0` için de geçerlidir.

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
* **[`verum audit --coord`](./msfs-coord.md)** — teorem başına `(Framework, ν, τ)`
  MSFS koordinatı (bu denetimin doğruladığı alt katman).
* **[`verum audit --coherent`](./coherence.md)** — işlemsel tutarlılık
  (α-cert ⟺ ε-cert karşılığı).
* **[Güvenilir çekirdek](./trusted-kernel.md)** — LCF çekirdeği ve `axiom`
  modülündeki `K-FwAx` kabul geçidi.

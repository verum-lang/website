---
sidebar_position: 2
title: proof
description: Kanıt taşıyan kod paketleri ve iyileştirme yansıması — her açık tür.
status: regression-only
locale: "tr"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/tr/docs/stdlib/proof"
---

# `core.proof` — Kanıt altyapısı {#core-proof-proof-infrastructure}

Kanıt paketi depolama, iyileştirme yansıması, taktik birleştiricileri ve
kanıt çekirdeği köprüleme için çalışma zamanı desteği. Bu kapsayıcılar
yapıtları tutar; bir paket oluşturmak veya `@verify(certified)` eklemek
mantıksal kabul anlamına gelmez. Taşınabilir denetleyici ve kapsamlı kaynak
detaylandırıcı bu çalışma zamanı taşıyıcılarından ayrıdır; bkz.
[doğrulama profili](../verification/knowledge-systems.md).

Kütüphanenin daha eski `core.verify.kernel_v0` modeli de yerel
denetleyiciden ayrıdır. Tamamlanmamış yerine koyma/indirgeme rutinleri,
üretim çekirdeğinin doğrulanmış bir uygulaması veya sağlamlık kanıtı olarak
yorumlanmamalıdır.

| Dosya | İçindekiler |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, paket işlemleri |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, SMT-LIB doğrulaması ve işlenmesi |
| `kernel_bridge.vr` | AST'den çekirdek kanıt terimine çeviri ilkelleri |
| `tactics/` | Taktik birleştiricileri, varsayılan taktikler ve özel taktik kaydı |
| `contracts_old.vr` | Anlık görüntü `old(...)` sözleşme yardımcıları |

---

## Kanıt Taşıyan Kod — `pcc.vr` {#proof-carrying-code-pcc-vr}

Necula tarzı kanıt paketi: bir VBC modülü, derlemesinin çözdüğü SMT
hedefleri için sertifikalar taşıyabilir; böylece alt akış tüketicileri
tüm derleyiciyi çağırmadan kanıtları yeniden doğrulayabilir.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 of the SMT-LIB goal

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // rendered SMT-LIB goal
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // solver-native proof term (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Çalışan istatistikler paketin kendisi üzerinden `b.metadata.certificate_count`
ve `b.metadata.total_duration_ms` aracılığıyla erişilebilir — `empty_bundle`
bunları sıfıra ilklendirir, `bundle_add` bunları hedef-özeti çakışmalarında
eşgüçlü (idempotent) olarak günceller (önceki girişi değiştirerek ve
`certificate_count` değerini çift saymadan `total_duration_ms` değerini farka
göre ayarlayarak), `bundle_remove` bir özet mevcutsa her ikisini de azaltır
ve `bundle_clear` `compiler_version` ile `source_path` değerlerini koruyarak
tüm girişleri sıfırlar. `GoalHash` ve `ProofCertificate`, `PartialEq`, `Eq`,
`Display` ve `Debug` protokollerini uygular (`GoalHash` ayrıca `Hash` ve
`Clone` da uygular). İki paketi birleştirmek için ikinci paketin
`certificates` eşlemesinin girişleri üzerinde `bundle_add` katlayın.

### Örnek {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### VBC içine gömme {#embedding-into-vbc}

`verum_vbc`, `@verify(certified)` etkin olduğunda bir `ProofBundle`
değerini VBC arşivinin `proof_certificates` bölümüne serileştirir.
Bir tüketici şunları yapabilir:

- sertifikaya **güvenir** ve doğrulamayı atlar;
- `cert.goal_text` + `cert.proof_object` verilerini belirtilen `solver`
  içine geri besleyerek çevrimdışı **yeniden doğrular**;
- paket eksik veya geçersizse **reddeder**.

---

## İyileştirme yansıması — `reflection.vr` {#refinement-reflection-reflection-vr}

Kullanıcı tanımlı saf yüklemlerin SMT çözücüsünde tanımlar olarak
görünmesini sağlar. **Sağlamlık kapısı**, yalnızca saf, tek ifadeli, kapalı
fonksiyonların yansıtılabilir olmasını zorunlu kılar — geri kalanı
derleyici tarafından yorumlanmamış (uninterpreted) olarak bırakılır.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn`, parametre-çeşit (parameter-to-sort) uzunluk eşitliğini
doğrular ve güvenli olmayan SMT-LIB tanımlayıcılarını veya çeşitlerini
reddeder (güvenilmeyen girdide paniklemek yerine `Maybe.None` döndürür).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Bir fonksiyon ancak ve ancak her üç koşul da sağlandığında yansıtılabilirdir.
Tipik başarısızlık nedenleri: G/Ç çağrıları, azalan bir ölçü (decreases
measure) olmadan yapısal olmayan özyineleme, ortamdan yakalanan serbest
değişkenler.

### SMT-LIB işleme {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl`, `(declare-fun NAME (S₁ … Sₙ) S)` üretir —
  yorumlanmamış bir fonksiyon bildirimi.
- `to_smtlib_axiom`, `(assert (forall ((x₁ S₁) … (xₙ Sₙ)) (= (NAME x₁ … xₙ) BODY)))`
  — veya sıfır argümanlı (nullary) fonksiyonlar için `(assert (= (NAME) BODY))`
  üretir. Özyinelemeli bir tanım yerine evrensel nicelenmiş bir denklem
  üretir; böylece çözücü `define-fun-rec` desteğine ihtiyaç duymadan
  birinci basamak parçalarda kalır.

### Örnek {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Compiler generates equivalent ReflectedFunction:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// The axiom form is what the solver sees:
let ax = to_smtlib_axiom(r);
```

Artık `Sorted<Int> is List<Int> { is_sorted(self) }` kullanılabilir bir
iyileştirme türüdür ve `is_sorted`, SMT çözücüsünün talep üzerine
açabileceği adlandırılmış bir yüklem olarak işlev görür.

---

## Çapraz başvurular {#cross-references}

- **[Doğrulama → iyileştirme yansıması](/tr/docs/verification/refinement-reflection)** — kullanıcı yüzeyi.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — bu sertifikaları üreten teorem / lemma DSL'i.
- **[Mimari → SMT entegrasyonu](/tr/docs/architecture/smt-integration)** — çözücünün bu türleri nasıl tükettiği.
- **[Mimari → VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** — bir VBC arşivinin `proof_certificates` bölümü.

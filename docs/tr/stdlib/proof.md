---
sidebar_position: 2
title: proof
description: "Kanıt taşıyan kod paketleri, iyileştirme yansıması, ön-durum sözleşme anlık görüntüleri, standart taktik kütüphanesi ve çekirdek-köprü bildirimleri."
status: partial
status_detail: "Yorumlayıcı altında core.proof.pcc kararlıdır ve core.proof.{reflection, contracts_old, kernel_bridge} kısmi yorumlayıcı kapsamına sahiptir (iyileştirme yansıtılabilirliği, ön-durum ContractsSnapshot ve çerçeve yükümlülüğü analizi, K-Refine taşıyıcı takma adları); core.proof.tactics denetlenmemiş durumdadır. Çalışma zamanı kanıt kapsayıcıları yapıtları tutar ve kendi başlarına mantıksal kabul sağlamaz."
locale: "tr"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/tr/docs/stdlib/proof"
---

# `core.proof` — Kanıt altyapısı {#core-proof-proof-infrastructure}

`core.proof`, **Ring 4 (`core/rings.toml` içinde `language-services`)** katmanında
yer alır ve Verum'un standart kütüphane kanıt altyapısını sağlar: Kanıt Taşıyan
Kod paketleri, iyileştirme yansıması, ön-durum sözleşme çerçeve analizi,
standart taktik kütüphanesi ve çekirdek-köprü bildirimleri.

`core.proof` beş alt modülünü kökten yeniden dışa aktarmadan bildirir; böylece
tüketiciler yalnızca gereksinim duydukları alt yüzeyi bağlar (örneğin
`mount core.proof.pcc.*;` veya `mount core.proof.tactics.*;`).

:::warning{title="Kapsayıcılar ve köprüler mantıksal kabul sağlamaz"}
`core.proof` içindeki çalışma zamanı kapsayıcıları kanıt yapıtlarını ve üst
verilerini saklar; bir `ProofBundle` oluşturmak, `@verify(certified)` eklemek
veya bir `kernel_bridge` bildirimine atıfta bulunmak mantıksal kabul **değildir**.
Taşınabilir kanıt denetleyicisi ve kapsamlı kaynak detaylandırıcı bu çalışma
zamanı taşıyıcılarından ayrıdır; bkz.
[doğrulama profili](../verification/knowledge-systems.md).

Kütüphanenin `core.verify.kernel_v0` modeli de yerel denetleyiciden ayrıdır ve
üretim çekirdeğinin doğrulanmış bir uygulaması veya sağlamlık kanıtı olarak
yorumlanmamalıdır.
:::

## Bir kanıt alt modülü seçme {#choosing-a-proof-submodule}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| VBC modüllerinde içerik adreslemeli SMT kanıt sertifikalarını paketlemek ve aramak | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Saf Verum işlevlerini SMT-LIB bildirimlerine ve tanımlayıcı aksiyomlara yansıtmak | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Ön-durum `old(...)` sözleşme anlık görüntülerini izlemek ve çerçeve yükümlülüklerini hesaplamak | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Standart kanıt taktiklerini (aritmetik, mantıksal, yapısal, yeniden yazım, meta) birleştirmek | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| K-Refine ön koşul takma adlarına ve `@framework` çekirdek köprü türlerine başvurmak | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, köprü bildirimleri | `core.proof.kernel_bridge` |
| Kademeli doğrulama düzeylerini/sertifikalarını ya da modal/doğrusal/ayırma mantıklarını yapılandırmak | [`core.verify`](./verify) veya [`core.logic`](./logic) | Kardeş doğrulama ve mantık modülleri |

## Hızlı başlangıç {#quick-start}

`core.proof.pcc` (yorumlayıcı altında **stable** olarak doğrulanmıştır) kullanarak içerik adreslemeli bir `ProofBundle` oluşturun:

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Modül haritası {#module-map}

| Alt modül | Görev | Anahtar öğeler |
|---|---|---|
| `core.proof.pcc` | İçerik adreslemeli Necula tarzı kanıt paketleri | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Saf fonksiyonların SMT-LIB bildirimlerine ve aksiyomlarına yansıtılması | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Ön-durum `old(...)` sözleşme anlık görüntüleri ve çerçeve analizi | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Standart taktik kütüphanesi (`mount core.proof.tactics.*;` ile yeniden dışa aktarılan 8 alt modül) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Çekirdek yerleşik işlevlerine K-Refine ön koşul takma adları ve `@framework` köprüleri | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 katı parametreli köprü, 20 sıfır argümanlı köprü |

---

## Kanıt Taşıyan Kod — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc`, Necula tarzı kanıt paketlerini temsil eder: bir VBC modülü,
derlemesinin çözümlediği SMT hedefleri için sertifikalar taşıyabilir; böylece
alt akış tüketicileri tüm derleyiciyi çağırmadan kanıtları çevrimdışı olarak
yeniden doğrulayabilir.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // deterministic hash of the SMT-LIB goal

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // rendered SMT-LIB goal
    public solver: Text,                 // e.g. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // solver-native proof term (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` ve `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Sertifikalar hedef-özeti ile anahtarlanmış bir `Map<Text, ProofCertificate>`
yapısında saklanır; bu da **amortismana tabi O(1)** arama (`bundle_lookup`) ve
**O(1)** boyut sorguları (`bundle_size`) sağlar. Çalışan istatistikler
`b.metadata` üzerinde tutulur:

- `empty_bundle`, `certificate_count` ve `total_duration_ms` alanlarını `0` ile ilklendirir.
- `bundle_add`, hedef-özeti çakışmalarında eşgüçlüdür (idempotent): var olan bir
  özeti değiştirmek `certificate_count` değerini çift saymadan
  `total_duration_ms` değerini süre farkına göre günceller.
- `bundle_remove`, özet mevcutsa eski bir girdiyi kaldırır ve her iki sayacı da
  azaltır (aksi halde paketi değiştirmeden döndürür).
- `bundle_clear`, `compiler_version` ve `source_path` değerlerini koruyarak
  tüm sertifikaları düşürür ve her iki sayacı sıfırlar.

`GoalHash` ve `ProofCertificate`, `PartialEq`, `Eq`, `Display` ve `Debug`
protokollerini uygular; `GoalHash` ayrıca `Hash` ve `Clone` uygular. İki
paketi birleştirmek için ikinci paketin `certificates` eşlemesinin girdileri
üzerinde `bundle_add` katlayın.

### Örnek {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### VBC içine gömme {#embedding-into-vbc}

`verum_vbc`, `@verify(certified)` etkin olduğunda bir `ProofBundle` değerini
VBC arşivinin `proof_certificates` bölümüne serileştirir. Bir tüketici kendi
dağıtım ilkesi altında sertifikaya güvenebilir, `cert.goal_text` ve
`cert.proof_object` verilerini denetleyiciye vererek çevrimdışı olarak yeniden
doğrulayabilir veya eksik ya da geçersiz paketlere sahip arşivleri
reddedebilir.

---

## İyileştirme yansıması — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection`, saf, tam ve kapalı kullanıcı yüklemlerinin SMT
çözücüsünde yorumlanmamış semboller olarak kalmak yerine tanımlayıcı
aksiyomlar biçiminde görünmesini sağlayan veri modelini ve SMT-LIB
oluşturucusunu sunar.

### `ReflectedFunction` ve SMT-LIB enjeksiyon korumaları {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Yansıtılan aksiyomlar alt akıştaki her çözücü sorgusuna girdiğinden, oluşturma
aşaması cümlecik (clause) enjeksiyonunu önlemek için katı SMT-LIB v2.6
doğrulaması uygular:

- `parameters.len()`, `parameter_sorts.len()` değerine eşit olmalıdır.
- `name` ve her parametre adı `is_smtlib_simple_symbol` koşulunu sağlamalıdır
  (boş olmayan ASCII harfi veya SMT-LIB v2.6 basit sembol noktalama işareti ile
  başlayıp ardından aynı karakterler ile rakamların gelmesi; tırnaklı `|...|`
  sembolleri kasıtlı olarak reddedilir).
- `return_sort` ve her parametre çeşidi `is_smtlib_sort_safe` koşulunu
  sağlamalıdır (boş olmayan, en fazla 256 bayt, dengeli parantezler ve boşluk ile
  sekme dışında `;`, `|`, `"`, `\`, DEL veya C0 denetim baytı içermeyen).
- `reflected_fn` ihlal durumunda panikler; `try_reflected_fn` güvenilmeyen veya
  serisi çözülmüş girdiler için `Maybe.None` döndürür.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Bir fonksiyon ancak ve ancak her üç koşul sağlandığında sağlamlık kapısından
geçer: saf (`Mutates` / `IO` / `Async` / `Fallible` hesaplama özellikleri
olmayan), kanıtlanabilir biçimde tam (total) ve kapalı (yalnızca kendi
parametrelerine ve önceden yansıtılmış sembollere atıfta bulunan).
`ReflectabilityVerdict`, `PartialEq`, `Eq`, `Display` ve `Debug` protokollerini
uygular.

### SMT-LIB işleme {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl`, `(declare-fun NAME (S1 ... Sn) S)` üretir.
- `to_smtlib_axiom`,
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))` — veya
  sıfır argümanlı (nullary) fonksiyonlar için `(assert (= (NAME) BODY))` —
  üreterek `define-fun-rec` gerektirmeden birinci basamak parçalar içinde kalır.

### Örnek {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Ön-durum sözleşme anlık görüntüleri — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old`, yürütme sonrası durumu `old(expr)` aracılığıyla
yürütme öncesi durumla karşılaştıran son koşullara (Eiffel, JML, Dafny ve
SPARK'ta olduğu gibi) yönelik standart kütüphane veri yapılarını ve çerçeve
analizi denetleyicisini sağlar.

:::note{title="Modülün neden contracts_old olarak adlandırıldığı"}
`_old` soneki, işlev son koşullarındaki **`old(expr)` ön-durum anlık görüntü
işlecine** atıfta bulunur — kullanımdan kaldırma işareti **değildir**. Bu modül
günceldir ve `ensures` cümlecikleri çağrı öncesi değerlere başvuran
değiştirici işlevler için yük taşıyıcıdır.
:::

### Türler ve işlemler {#types-and-operations}

Anlık görüntüler `Map<Text, Text>`, son koşullar ve çerçeveler ise `Set<Text>`
ile desteklenir; bu nedenle aramalar ve üyelik denetimleri **amortismana tabi
O(1)** sürede, çerçeve analizi ise **O(|old_refs| + |modifies|)** sürede
çalışır.

| Tür | Kurucular ve işlevler | Anlambilim |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Konum adına göre anahtarlanmış ön-durum eşlemi; son yazma kazanır; `Maybe.None` (izlenmeyen), `Maybe.Some("")` (izlenen boş dizgi) değerinden ayrıdır |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | `old(...)` tarafından yakalanan bir konuma soyut başvuru |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | `old(...)` üzerinden okunan konumları ve son-durumda kısıtlanan konumları izler |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Bir işlevin değiştirmesine izin verilen konumlar kümesini bildirir |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | `locations_to_snapshot`, `unconstrained_modifications` (çerçevede değiştirilmiş ancak `old(...)` ile hiç başvurulmamış) ve `redundant_old_refs` (çerçeve dışında `old(...)` ile başvurulmuş, dolayısıyla son-duruma totolojik olarak eşit) alanlarını raporlar |

### Örnek: değiştirici bir sözleşme için çerçeve yükümlülüklerini denetleme {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modeller: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Kısıtlanmamış değiştirilen bir konum eklemek uyarı üretir
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Standart taktik kütüphanesi — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics`, Verum'un yerleşik kanıt taktiklerini sekiz konuya özgü
alt modülde düzenler ve tek bir `mount core.proof.tactics.*;` ifadesinin tüm
kütüphaneyi kapsama alması için hepsini genel olarak yeniden dışa aktarır.
Projeye özgü taktik tanımları içe aktarılan cog'ları, onlar da standart
kütüphaneyi gölgeler.

### 1. Temel (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Çözümleme merdivenlerinde ilk denenen sıfır-SMT yapısal kapatıcılar:

| Taktik | Davranış |
|---|---|
| `refl()` | Sözdizimsel yansımayı (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`) kapatır; sadeleştirme yapmaz |
| `assumption()` | En son bildirilen eşleşen yerel hipotezi kullanarak hedefi kapatır |
| `trivial()` | `first { refl; assumption; simp }` çalıştırır |
| `exact(term: Expr)` | Çekirdek tarafından yapısal olarak denetlenen, açıkça sağlanmış bir kanıt terimiyle hedefi kapatır |
| `by_axiom(name: Text)` | Kayıtlı bir aksiyomu adıyla arar ve uygular; denetimler için çerçeve atfını korur |

### 2. Aritmetik (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

`first { ... }` bloklarında aritmetik denemeleri en ucuzundan (`norm_num` /
`omega`) en pahalısına (`nlinarith`) doğru sıralayın:

| Taktik | Parça |
|---|---|
| `norm_num()` | Sabit değer normalleştirme (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Sabit ölçeklemeli `Int` üzerinde niceleyicisiz doğrusal tamsayı aritmetiği (LIA) |
| `linarith()` | `Float` / `Real` üzerinde doğrusal gerçel/rasyonel aritmetik (LRA) |
| `nlinarith()` | Tamsayılar ve gerçel sayılar üzerinde doğrusal olmayan polinom aritmetiği |
| `ring()` | Değişmeli halka polinom normalleştirmesi (saf halka özdeşlikleri için doğrusal olmayan SMT'den hızlıdır) |
| `field()` | Bölmeyi kabul eden cisim normalleştirmesi; `denominator != 0` yan koşulları üretir |

### 3. Mantıksal (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Taktik | Davranış |
|---|---|
| `intro()` / `intro_as(name: Text)` | Bir gerektirme öncülünü (`P -> Q`) veya evrensel bağlayıcıyı (`forall x: T. P(x)`) tanıtır |
| `split()` | Bir tümel bağlaç hedefini (`P && Q`) `P` ve `Q` alt hedeflerine böler |
| `left()` / `right()` | Bir tikel bağlaç hedefinin (`P \|\| Q`) sol veya sağ dalına karar verir |
| `witness(term: Expr)` | Varlıksal bir hedef (`exists x: T. P(x)`) için bir `t` tanığı sağlar |
| `auto()` | Varsayılan iş gücü: `trivial` → `simp` → `intro` → yapısal bağlaçlar → `smt` geri dönüşü |
| `smt()` | Yetenek-yönlendirmeli SMT çözücü dağıtımı |
| `blast()` | Birden çok taktik arasında paralel portföy araması (ilk başarı kazanır) |
| `by_contradiction()` | Olmayana ergi ile klasik kanıt (hedefin değilini alır ve `False` türetir) |

### 4. Yapısal (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Verum tümevarımsal toplam türleri (`type T is A | B(...)`) için türetilen
tümevarım ve durum analizi ilkelerini tüketir:

| Taktik | Davranış |
|---|---|
| `induction(var: Hypothesis)` | `var` üzerinde yapısal tümevarım; özyinelemeli konumlar için tümevarım hipotezleriyle kurucu başına bir alt hedef açar |
| `induction_on(measure: Expr)` | Azalan bir `m: T -> Nat` ölçüsü üzerinde iyi-kurulmuş (well-founded) tümevarım |
| `destruct(var: Hypothesis)` | Yeni yük adlarıyla `var` varyantları üzerinde tümevarımsız durum bölmesi |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Her kurucu yükünü açıkça adlandıran durum bölmesi |
| `case(prop: Expr)` | Bir önerme üzerinde klasik durum bölmesi (`P` ve `¬P`) |
| `cases(var: Hypothesis)` | `destruct` ardından her dalı `trivial` / `auto` ile kapatmanın kısayolu |

### 5. Yeniden yazma (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Taktik | Davranış |
|---|---|
| `simp()` | Sabit noktaya ulaşana dek etkin sadeleştirme kümesiyle normalleştirir |
| `simp_with(lemmas: List<Expr>)` | Sadeleştiriciyi açık bir lemma listesiyle kısıtlı olarak çalıştırır |
| `rewrite(eq: Expr)` | `eq: a == b` verildiğinde `a` görünümlerini `b` olarak yeniden yazar |
| `rewrite_reverse(eq: Expr)` | `eq: a == b` verildiğinde `b` görünümlerini `a` olarak yeniden yazar |
| `unfold(name: Text)` / `fold(name: Text)` | `@logic` ek açıklamalı bir tanımı genişletir veya yeniden katlar |
| `change(new_goal: Expr)` | Hedefi tanımsal olarak eşit bir ifadeyle değiştirir |
| `symm()` | `a == b` ifadesini `b == a` biçimine çevirir |
| `trans(mid: Expr)` | `a == c` hedefini `a == mid` ve `mid == c` hedeflerine böler |
| `congr()` | Eşleşen baş semboller üzerinde eşlik (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Birleştiriciler (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Taktik | Yüzey / programatik anlambilim |
|---|---|
| `skip()` / `fail()` | Monoid birim elemanları: `skip` durumu değiştirmeden başarılı olur; `fail` her zaman başarısız olur |
| `seq(first: Tactic, then: Tactic)` | `first` tarafından üretilen her alt hedef üzerinde `then` çalıştıran sıralı bileşim (`first; then`) |
| `orelse(primary: Tactic, fallback: Tactic)` | `primary` dene; başarısızlık durumunda `fallback` çalıştır (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | En iyi çaba `try { body }` (`body \| skip` ile eşdeğer) |
| `repeat_n(count: Int, body: Tactic)` | En fazla `count` adıma kadar sınırlı yineleme (başarısızlıkta veya değişmeyen hedefte durur) |
| `repeat_until_done(body: Tactic)` | Hedef değişmeyi durdurduğunda otomatik olarak duran sınırsız yineleme |
| `first_of(alternatives: List<Tactic>)` | Seçenekleri sırayla dener ve ilk başarıyı korur |
| `all_goals(body: Tactic)` | `body` taktiğini her açık alt hedefe bağımsız olarak uygular; herhangi biri başarısız olursa başarısız olur |
| `focus(index: Int, body: Tactic)` | Yürütmeyi `index` numaralı alt hedefle sınırlar |
| `case_focus(label: Text, body: Tactic)` | `intro_as` veya `case` tarafından tanıtılan adlandırılmış bir alt hedefe odaklanır |
| `per_goal_split(branches: List<Tactic>)` | `branches` dallarını açık alt hedeflere bire bir dağıtır (sayı uyuşmazlığında başarısız olur) |
| `solve(body: Tactic)` | Tam çözümleme koruması: `body` çalıştırır ve açık hedef kalırsa başarısız olur |

Taktik sadeleştiricisi tarafından zorunlu kılınan birleştirici cebirsel yasaları:

- `skip ; t ≡ t` ve `t ; skip ≡ t` (sıralama için sol/sağ birim)
- `(t ; u) ; v ≡ t ; (u ; v)` (birleşme)
- `fail | t ≡ t` ve `t | fail ≡ t` (seçim için sol/sağ birim)
- `repeat_n(0, t) ≡ skip` ve `repeat_n(1, t) ≡ t`
- Açık hedefler kaldığında `solve { skip } ≡ fail`

### 7. İleri akıl yürütme (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Taktik | Davranış |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | `proof` aracılığıyla bir ara olgu `ty` kanıtlar ve yerel hipotez bağlamında `name` olarak bağlar |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Bildirim sırasıyla açık tür/terim örnekleme argümanlarıyla bir lemma uygular |

### 8. Taktik üst-ilkelleri (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Taktik | Davranış |
|---|---|
| `quote(body: Tactic)` | Bir taktik ifadesini işlenebilir bir tutamaç olarak erteler |
| `unquote(handle: Tactic)` | Alıntılanmış bir taktik tutamacını yürütür (`unquote(quote(t)) ≡ t` yapısal gidiş-dönüş yasasını sağlar) |
| `goal_intro()` | Şekil tabanlı dağıtım için geçerli hedef ifadesinin değişmez bir değer anlık görüntüsünü yakalar |
| `hypotheses_intro()` | Geçerli yerel hipotez listesinin değer anlık görüntüsünü yakalar |

### Örnek: ileri zincirleme ve çözümleme korumalarını birleştirme {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Çekirdek köprüsü — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge`, `crates/verum_kernel/` içindeki algoritmik
çekirdek dağıtıcılarıyla eşleştirilmiş `@framework` aksiyom bildirimlerini
sunar (`verum audit --kernel-intrinsics` ve `verum audit --kernel-discharged-axioms` ile
incelenir).

:::warning{title="Güven sınırı"}
`core.proof.kernel_bridge` içindeki her bildirim bağımsız bir Verum kanıt
gövdesi değil, bir `@framework` aksiyomudur. Bir köprü aksiyomuna atıfta
bulunmak denetim çizgesinde ilgili Rust çekirdek modülüne bağımlılığı kaydeder;
somut bir anlamsal model oluşturmaz veya bağımsız teorem öncüllerini
çözümlemez.
:::

### K-Refine ön koşul takma adları {#k-refine-precondition-aliases}

Dört iyileştirme türü takma adı, çekirdek dağıtıcısı ön koşullarını doğrudan
argüman türlerine yükseltir; böylece geçersiz çağrılar dağıtıcıya ulaşmadan
önce çekirdeğin `K-Refine` kuralı altında tür oluşturma zamanında başarısız olur:

| Takma ad | Tanım | Görev |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Boş olmayan diyagram boyutları, lif sayıları ve tanık düzey sayıları |
| `NonNegInt` | `Int{>= 0}` | Negatif olmayan sıra numaraları, budama dizinleri ve evren dizinleri |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-kategori veya daha yüksek düzeyler (ör. düzleştirme, epi-mono çarpanlara ayırma) |
| `True` | `Bool{== true}` | Zorunlu boolean ön koşul tanıkları (Giraud aksiyomları, Pronk BF1–BF5, SAFT koşulları) |

### Katı parametreli köprüler {#strict-parameterised-bridges}

| Aksiyom | Parametreler | Alttaki çekirdek yordamı |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | `identity_is_equivalence` çekirdek kuralı |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Sıfır argümanlı çekirdek köprüleri {#zero-argument-kernel-bridges}

| Aile | Aksiyomlar |
|---|---|
| Yoneda ve Kan genişlemeleri | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Liflemeler ve düzleştirme | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Eşlenikler ve yansıtıcı alt kategoriler | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Denklikler, limitler ve budama | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Çarpanlara ayırma, kesirler ve toposlar | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Temeller, taktikler ve denetim kapıları | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Uyumluluk durumu {#conformance-status}

| Alt modül | Durum | Uyumluluk paketi ve notlar |
|---|---|---|
| `core.proof.pcc` | **kararlı** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, `ProofBundle` add/lookup/remove/clear/eşgüçlülük |
| `core.proof.reflection` | **kısmi** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` ve `is_reflectable` |
| `core.proof.contracts_old` | **kısmi** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — ön-durum `ContractsSnapshot` (`None` vs `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` ve `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **belgelenmemiş** | Sekiz standart taktik alt modülü |
| `core.proof.kernel_bridge` | **kısmi** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — K-Refine taşıyıcı takma adları (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); `@framework` çekirdek köprüsü aksiyomları ayrıdır |

## Ayrıca bkz. {#see-also}

- **[Doğrulama → iyileştirme yansıması](/tr/docs/verification/refinement-reflection)** — `@logic` yansıması için kullanıcı kılavuzu.
- **[Doğrulama → kanıtlar](/tr/docs/verification/proofs)** — kanıt sertifikaları üreten teorem ve lemma sözdizimi.
- **[Doğrulama → taktik DSL](/tr/docs/verification/tactic-dsl)** — özel taktikler ve birleştiriciler yazma.
- **[Doğrulama → sözleşmeler](/tr/docs/verification/contracts)** — `requires`, `ensures` ve `old(...)` son koşulları.
- **[Doğrulama → güvenilir çekirdek](/tr/docs/verification/trusted-kernel)** — yerel kanıt denetleyicisi mimarisi.
- **[Mimari → SMT entegrasyonu](/tr/docs/architecture/smt-integration)** — çözücünün yansıtılmış aksiyomları ve sertifikaları nasıl tükettiği.
- **[Mimari → VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** — bir VBC arşivinin `proof_certificates` bölümü.
- **[Stdlib → verify](/tr/docs/stdlib/verify)** — doğrulama düzeyleri, deneme ilkesi, sertifikalar ve sağlamlık envanterleri.
- **[Stdlib → meta](/tr/docs/stdlib/meta)** — `core.meta.tactic` ve derleme zamanı üstprogramlama.

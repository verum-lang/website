---
sidebar_position: 11
title: Diferansiyel Lean Denetleyicisi
description: "Verum'un güvenilir taban çekirdeği ile bağımsız bir Lean yürütülebilir dosyası (verum_replay_checker) arasındaki sertifika bazlı uyuşma kapısı. 24 sertifikalık kanonik bir test demeti her iki sistemden geçirilir; sertifika bazlı kararların uyuşması gerekir. Üçlü kanıtlayıcı yeniden oynatması sağlamlık dışa aktarımının meta-teori biçimini denetlerken, bu kapı işlemsel çekirdeği — yani yeniden gerçeklenim ile aynı kabul/ret yargılarını — denetler."
locale: "tr"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/tr/docs/architecture/differential-lean-checker"
---

# Diferansiyel Lean Denetleyicisi {#differential-lean-checker}

> Durum: yük taşıyan CI kapısı. 24 sertifikalık kanonik test demeti her
> sürümde güvenilir taban çekirdeğinden ve Lean ReferenceChecker'dan
> geçirilir; sertifika bazlı karar uyuşmazlığı denetimi başarısız kılar.

## Hızlı başlangıç {#quick-start}

Bağımsız kanıt denetleyicilerinin çalışma zamanı denetimiyle birlikte özdeş biçimde doğruladığı sınırlı bir birleşme yasasını çalıştırın:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Bu kapının varlık nedeni {#1-why-this-gate-exists}

Şema denetimi, bildirilen kural envanterini denetler ve soyut türleme
yargılarını dışa aktarır. Lean ve Coq desteklenen kural şemalarını yeniden
oynatabilir. Isabelle yapısal parçayı denetler. Agda envanteri kaydeder.
[Dış kanıtlayıcı doğrulaması](./external-prover-verification.md)

Diferansiyel denetleyici, yerel denetleyicinin ve Lean karşılığının
aynı sertifikayı kabul edip etmediğini veya reddedip etmediğini sorar.

Her iki çekirdekte de meta-teori biçim uyuşmazlığı olarak yüzeye
çıkmayan bir hata — yanlış bir de Bruijn kaydırması, kaçırılan bir eta
durumu, hatalı bir yerine koyma, evren aritmetiğinde bir eksik/fazla
hatası — tam olarak meta-teori denetleyicisinin yakalayamayacağı türden
bir hatadır. Yük taşıyan çözüm, **aynı sertifikayı her iki gerçeklenimden
de geçirip kararları karşılaştırmaktır**.

`--differential-lean-checker` tam olarak budur. Bu tasarım örüntüsünün
ortaya çıkardığı temsili hata sınıfı için
[§5](#5-bug-class-this-gate-is-designed-to-catch) bölümüne bakın.

## 2. İki çekirdek {#2-the-two-kernels}

| Çekirdek | Gerçeklenim |
|----------|-------------|
| **Güvenilir taban** | Bir de Bruijn `Term` kalkülüsü üzerinde çekirdeğin çift yönlü tür denetleyicisi. Karar otoritesi. |
| **Lean referansı** | Yapısal olarak özdeş bir `Term` ADT üzerinde Lean 4 ile bağımsız yeniden gerçeklenim (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`). Sağlamlaştırılmış dört çekirdek değişmezini yansıtır: η-tamlığı, evren taşması koruması, WHNF yakıt tavanı ve iddia edilen tür doğrulaması. |

İki gerçeklenim aynı türleme kuralı belirtimine
(`crates/verum_kernel/src/proof_tree.rs` ve
`crates/verum_proof/src/proof_checker.rs`) karşı ayrı ayrı yazılmıştır
— yalnızca içlerinden birinde bir hata olduğunda uyuşmamaları amaçlanır.

## 3. 24 sertifikalık kanonik test demeti {#3-the-24-cert-canonical-battery}

Test demeti (`crates/verum_kernel/src/canonical_battery.rs` içindeki
`canonical_battery()`), yük taşıyan her çekirdek yolunu çalıştırmak için
özel olarak hazırlanmıştır ve çekirdek crate'inde tek doğruluk kaynağı
olarak yaşar: aynı 24 sertifika hem bu kapıdan (Rust↔Lean diller arası)
**hem de** süreç içi N-çekirdek kapısından
([üç çekirdekli diferansiyel](./three-kernel-differential.md)) geçer.
Test demetini düzenlemek tek bir yerde gerçekleşir; her iki kapı da yeni
kapsamı otomatik olarak alır.

### Kabul yolu sertifikaları (15 sertifika — her iki çekirdek de kabul etmelidir) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| Sertifika Kimliği | Terim | İddia edilen tür | Çalıştırılan çekirdek kuralları |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | En düşük evrende T-Univ |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | Orta kulede T-Univ |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` düzeyinde T-Lam-Intro + T-Var |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | `U(3)` düzeyinde T-Lam-Intro + T-Var |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Çokbiçimli özdeşlik (derinlik 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (tanım/değer kümesinin `max` değeri) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Evren kulesi üst sınırı |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + dış bağlayıcı araması |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | Daha yüksek evrende T-Pi-Form |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | `U(0)` düzeyinde özdeşlik oku |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Derin bağlayıcı araması (derinlik 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | β/η indirgemesi üzerinden T-Conv |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | İç içe T-Pi-Form (derinlik 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | İç içe T-Lam-Intro (derinlik 2) |

### Ret yolu sertifikaları (9 sertifika — her iki çekirdek de reddetmelidir) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| Sertifika Kimliği | Terim | İddia edilen tür | Neden reddedildi |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ ihlal edildi (bir evren düzeyini atlar) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | Boş bağlamda ilişkisiz değişken (T-Var) |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | T-Conv uyuşmazlığı (işlev `U(0)` olarak iddia edildi) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | T-App-Elim tanım kümesi uyuşmazlığı (`U(5)` vs `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | İşlev olmayan bir şeye uygulanan T-App-Elim |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | Kesin evren ardılı hiçbir zaman `0` değerine sarmamalıdır |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | `claimed_type` doğrulaması: kendisi de bir tür olmalıdır |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | İç içe T-App-Elim tanım kümesi uyuşmazlığı |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | T-Conv uyuşmazlığı (işlev `U(1)` olarak iddia edildi) |

Toplam: 24 sertifika (15 kabul + 9 ret). Test demeti gerilemeye karşı
kapalıdır — çekirdeğe karşı keşfedilen her yeni kusur
`canonical_battery()` içine bir gerileme girdisi ekler.

## 4. Protokol {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 CanonicalCert girdisi      │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ güvenilir taban    │           │ Test demetini      │
  │ çekirdeği          │           │ serileştir         │
  │                    │           │ → JSON dosyası     │
  │ Certificate::      │           └─────────┬──────────┘
  │ verify(cert)       │                     │
  │ her sertifika için │                     ▼
  │                    │           ┌────────────────────┐
  │ → Vec<Verdict>     │           │ lake build         │
  └─────────┬──────────┘           │ verum_replay_      │
            │                      │ checker (Lean exe) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Lean exe çalıştır  │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → JSON kararları   │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Sertifika bazlı ok   │
                 │ alan eşitliğini      │
                 │ çapraz denetle       │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Toplam: 24, Uyuşan: 24,  │
               │ Uyuşmayan: 0             │
               └──────────────────────────┘
```

Lean yürütülebilir dosyası (`verum_replay_checker`),
`verification/external/lean/lakefile.toml` içinde tanımlanan bir Lake
hedefidir. Rust denetim donanımı (`crates/verum_cli/src/commands/audit.rs`
içindeki `load_differential_battery()`) bunu istek üzerine derler (ilk
derlemeden sonra önbelleğe alınır), ardından ilk komut satırı argümanı
olarak test demeti JSON yolunu vererek çağırır. Çıktı stdout'tan
okunur, ayrıştırılır ve Rust kararlarıyla çapraz karşılaştırılır.

Kararlar yalnızca `ok : Bool` alanına göre karşılaştırılır — hata
etiketleri tanılama okuması için saklanır ancak gerçeklenimler arasında
eşleşmesi **gerekmez** (farklı hata kategorileri bir doğruluk iddiası
değil, bir gerçeklenim seçimidir).

## 5. Bu kapının yakalamak üzere tasarlandığı hata sınıfı {#5-bug-class-this-gate-is-designed-to-catch}

Diferansiyel örüntü, yalnızca yapısal olarak farklı iki çekirdek aynı
girdi üzerinde anlaşmazlığa düştüğünde görünür hâle gelen algoritmik
sapmaları yakalar. Gerileme demetindeki temsili bir durum: evren
kulesi üst sınırı. Çekirdeğin sertifika doğrulayıcısı `claimed_type`
türünü çıkarsadığında, `Universe(u32::MAX)` ardılı üzerinde
`UniverseOverflow` tetikler — `claimed_type` evren kulesinin tepesinde
geçerli bir tür *olmasına* rağmen. Lean'deki `Nat` sınırsızdır; bu
nedenle naif bir Lean gerçeklenimi sertifikayı kabul ederken güvenilir
taban çekirdeği doğru biçimde reddeder.

Verum'un çözümü: sertifika doğrulaması, tür denetimi adımından gelen
`UniverseOverflow` hatasını "claimed_type evren kulesinin tepesinde
yaşıyor — hâlâ bir tür" olarak ele alır. Çıkarsanan ve iddia edilen
türler arasındaki sonraki tanımsal eşitlik denetimi, aşağı akıştaki
gerçek tür uyuşmazlıklarını yakalar. Sınır sertifikası
(`defect-2-univ-max-minus-one-ok`) kalıcı olarak gerileme demetinin
bir parçasıdır.

## Genel iz sertifikaları {#general-trace-certificates}

Taşınabilir denetleyici; eksiksiz birinci dereceden veri türü
bildirimlerini, sahipli kurucuları, bağımlı kurucu alanlarını, dizinli
aileleri, bağımlı tümevarımı ve denetlenmiş yerel tanımları destekler.
Dizin tanım kümeleri bağımlı bir teleskop oluşturur; kurucu sonuç
dizinleri ve özyinelemeli alan dizinleri buna göre denetlenmelidir.
`verification/certificates/check_indexed_induction.py`, genel bir dizinli
vektör uzunluğu teoremini yeniden oynatır ve değiştirilmiş dizinleri veya
tümevarım kanıtını reddeder. Bağımsız Lean referans denetleyicisi aynı
serileştirilmiş sertifikayı tüketir; teorem adından veya üstveriden bir
kanıt kuralı seçmez.

`verification/certificates/generate_conservative_refinement.py`, sonlu
yürütme ve gözlem korumasının kapalı genel kanıtlarını oluşturur. Bunlar
durum ve eylem türleri, geçiş işlevleri, duruma bağımlı eylem yükseltme
ve izdüşüm üzerinden niceleme yapar. Yürütülen her kabul edilebilir
eylemde adım değişme özelliği (step commutation) gereklidir. Sonuç,
ziyaret edilen durumları ve sonlandırma ile reddetme yükleri dahil olmak
üzere ayrı devam, durdurma ve reddetme sonuçlarını korur. Gözlem
koruması ayrıca noktasal gözlem değişme özelliği gerektirir.

Kabul denetimini Verum depo kökünden çalıştırın:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

Çalıştırıcı, gerçek sınırlı yerel süreci ve bağımsız Lean yeniden
oynatmasını kullanır. Kontroller, özgün biçimsel ifadeyi korurken devam
durumunu, sonuç sınıflandırmasını, yükleri, özyinelemeli kabul
edilebilirliği ve gözlem kanıtlarını değiştirir. Ret kanıt denetimine
ulaşmalıdır; bir çözme hatası veya tükenen kaynak bütçesi başarılı bir
negatif kontrol sayılmaz.

Bu kanıtlar koşullu yürütme yasalarıdır. Öğrenme, arama veya seçim
kalitesini, yükseltilmiş bir başlangıç durumunun evrensel erişilebilirliğini
veya belirli bir çalışma zamanının geçiş ve teslim önkoşullarına ilişkin
gerçeklenimini kurmazlar. Bağımsız referans denetleyici uyuşması da
Rust denetleyicisinin gerçeklenim doğruluğunun bir kanıtını oluşturmaz.

## 6. Yerel olarak çalıştırma {#6-running-locally}

Komutları Verum depo kökünden çalıştırın.
`verification/external/lean/lean-toolchain` kesin Lean sürümünü seçer;
ikinci bir sürüm tutmak yerine yerel denetimler ve CI için bu sabitlemeyi
kullanın.


```bash
# Varsayılan — güvenilir taban çekirdeğini + Lean yürütülebilir dosyasını çalıştırır, sertifika bazlı kararları raporlar.
verum audit --differential-lean-checker

# Makine tüketimi için JSON çıktısı. Test demeti + Rust kararları
# target/audit-reports/differential-lean/battery.json dosyasına kaydedilir;
# Lean kararları ve son karar stdout'a yazılır.
verum audit --differential-lean-checker --format json
```

Önkoşullar:
- elan aracılığıyla Lean 4: <https://leanprover.github.io/get_started/>
- Lake derleme adımı artımlıdır: ilk derleme `verum_replay_checker`
  ikilisini derler ve sonraki çalıştırmalar önbelleğe alınmış ikiliyi
  yeniden kullanır.

## 7. CI'a bağlama {#7-wiring-in-ci}

Bu kapı `verum audit --bundle` (şemsiye denetim) komutunun bir parçasıdır.
Üçlü kanıtlayıcı yeniden oynatmasının yanında GitHub Actions matrisine
ekleyin:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (her iki kapı için de gereklidir)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

CI başarısızlık kipi: herhangi bir sertifika uyuşmazsa, donanım sıfır
olmayan bir çıkış koduyla çıkar ve uyuşmayan sertifika kimliklerini her
iki kararla birlikte yazdırır. Hata ayıklama inceleme örüntüsü şöyledir:

1. Test demeti JSON'undan sertifikanın `term` ve `claimed_type`
   alanlarını okuyun.
2. Her iki gerçeklenimi adım adım izleyin (`cargo test -p verum_proof` ve
   `cargo test -p verum_kernel canonical_battery -- --nocapture` ile
   yerel denetleyici; `ReferenceChecker.lean` üzerinde `lake env lean` ile
   Lean).
3. `crates/verum_kernel/src/proof_tree.rs` ve
   `crates/verum_proof/src/proof_checker.rs` içindeki türleme kurallarına
   göre *yanlış* kararı üreten çekirdek, hatayı içeren çekirdektir.

## 8. Bakım {#8-maintenance}

Test demetine **yeni bir sertifika eklerken**:

1. `crates/verum_kernel/src/canonical_battery.rs` içindeki
   `canonical_battery()` işlevine bir `CanonicalCert::accept(...)` veya
   `CanonicalCert::reject(...)` girdisi ekleyin. Gelecekteki gerileme
   başvuruları için kararlı bir kebab-case kimliği kullanın;
   `crates/verum_cli/src/commands/audit.rs` içindeki
   `load_differential_battery()` doğrudan bu tek doğruluk kaynağından
   yansıtma yapar.
2. `verum audit --differential-lean-checker` ve
   `verum audit --differential-kernel` komutlarını çalıştırın. Güncellenen
   test demeti birleştirmeden önce oybirliğiyle uyuşmaya ulaşmalıdır.

**Bir çekirdek uyuşmazlığı bulduğunuzda** (yani kapı başarısız olduğunda):

1. `canonical_battery()` içine en küçük başarısız gerileme sertifikasını
   ekleyin.
2. Hatalı davranan çekirdekleri düzeltin ve kusur sınıfını kanonik test
   demeti yorumlarında ve çekirdek birim testlerinde belgeleyin.
3. Sertifikanın tüm denetleyiciler arasında oybirliğiyle uyuşmaya geçtiğini
   doğrulayın.

## 9. Çapraz başvurular {#9-cross-references}

- Üretilen kural şemalarının kapsamı ve varsayımları [Dış kanıtlayıcı doğrulaması](./external-prover-verification.md) sayfasında açıklanmıştır.
- [Güvenilir Çekirdek](./trusted-kernel.md) — bu kapının üzerine bir
  diferansiyel ikinci görüş katmanı eklediği TCB.
- [`verum audit` CLI yüzeyi](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tam denetim bayrağı tablosu.

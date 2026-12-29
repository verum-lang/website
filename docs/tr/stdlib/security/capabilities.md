---
sidebar_position: 14
title: "capabilities — izin kapılama ve sınırlar"
description: "core.security.permission üzerinden çalışma zamanı izin kapılaması, değer düzeyinde yetki kısıtlamaları, derleyici sınıflandırma ek açıklaması sınırları ve çalışma zamanı etiketlerinden ayrımı."
status: partial
status_detail: "Halka 5 (alan). core-tests/security/permission yorumlayıcı altında geçer; değer düzeyinde yetki kısıtlamaları ve derleyici sınıflandırma ek açıklamaları ayrı mekanizmalar olarak çalışır ve yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/tr/docs/stdlib/security/capabilities"
---

# Yetkiler, izin kapılaması ve sınıflandırma sınırları {#capabilities-permission-gating-and-classification-boundaries}

**Halka 5 (`domain`) — `core.security.permission` çalışma zamanı kapılaması ve dil düzeyi yetki sınırları**

Verum, güvenlik incelemelerinde sıklıkla birbiriyle karıştırılan dört
mekanizmayı birbirinden ayırır. Hangi mekanizmanın neyi zorunlu kıldığını
bilmek, desteklenmeyen ek açıklamalara yanlış güvenilmesini önler:

| Mekanizma | Modül / Sözdizimi | Gerçekte ne yaptığı |
|---|---|---|
| **Çalışma zamanı izin yönlendiricisi** | `core.security.permission` | Açık çalışma zamanı izin denetimlerini `(PermissionScope, target_id)` önbelleklenmiş kararlar ve telemetri sayaçlarıyla konak/yorumlayıcı `PermissionRouter` üzerinden yönlendirir |
| **Değer düzeyinde yetki kısıtlamaları** | `T with [Read, Write]` | Tür düzeyinde bir değer üzerinde izin verilen işlemleri daraltır (asla yeni yetki vermez) |
| **Çalışma zamanı sınıflandırma etiketleri** | `core.security.labels` | Çalışma zamanı `Label` değerlerini ve açık `flows_to` / `join` karşılaştırmalarını taşır |
| **Derleyici sınıflandırma ek açıklamaları** | `@classification`, `@declassify` | Yükseltilmiş `mls_level` altında statik bildirim ve bağlam sınırı denetimleri; çalışma zamanı etiketlerinden ayrıdır |

:::warning{title="core.security.capabilities modülü veya @cap(...) sözleşmesi yoktur"}
`core.security.capabilities` bir standart kütüphane modülü **değildir** ve
`@cap(...)` yerleşik bir yetkilendirme özniteliği **değildir**. Tanınmayan
bir öznitelik herhangi bir ilkeyi zorunlu kılmadan bir uyarıyla derlenebilir.
Tanınan öznitelikler için [öznitelik kayıt defterine](/tr/docs/reference/attribute-registry)
başvurun ve çalışma zamanı izin denetimleri için `core.security.permission`
kullanın.
:::

---

## `core.security.permission` — çalışma zamanı izin yönlendiricisi {#core-security-permission-runtime-permission-router}

`core.security.permission`, çalışma zamanı `PermissionRouter` bileşenine
yönelik standart kütüphane köprüsünü dışa açar. Kapılı sistem işlemleri — ham
sistem çağrıları, dosya sistemi erişimleri, ağ bağlamaları/bağlantıları, süreç
denetimi, ham bellek işlemleri, kriptografik konak RNG/HSM çağrıları ve
ayrıcalıklı saatler — yürütülmeden önce `(scope, target_id)` çiftlerini bu
yönlendiriciden geçirir. Bir `Deny` kararı işlemi yapılandırılmış bir
`PermissionDenied` hatasına kısa devre yaptırır.

### Hızlı başlangıç — dosya sistemi ve ağ işlemlerini kapılama {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Somut bir işlemi `Result` döndüren bir yardımcının arkasına sarmalama:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Kapsamlar, bir kapsamdaki kararın başka bir kapsamı takma adlamaması veya
zehirlememesi için hedef tanımlayıcı ad alanlarını böler (örneğin
`(PermissionScope.Syscall, 99)` ve `(PermissionScope.FileSystem, 99)` ayrı
önbellek anahtarları işgal eder).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Varyant | Aktarım etiketi | Tipik `target_id` kuralı |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Platform sistem çağrısı numarası |
| `PermissionScope.FileSystem` | `1_u32` | Çözümlenmiş yolun kararlı özeti (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | `"host:port"` kararlı özeti (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Süreç / sinyal işlem türü |
| `PermissionScope.Memory` | `4_u32` | Ham bellek bölgesi türü veya boyut sınıfı |
| `PermissionScope.Cryptography` | `5_u32` | Kriptografik algoritma veya konak RNG / HSM etiketi |
| `PermissionScope.Time` | `6_u32` | Ayrıcalıklı saat tanımlayıcısı (örn. `clock_settime`) |

`PermissionScope` yöntemleri:

- `name(self) -> Text` — kararlı varyant adını (`"Syscall"`, `"FileSystem"`, …) döndürür.
- `to_wire_tag(self) -> UInt32` — kapsamı `0..=6` aktarım etiketine eşler.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — ters eşleme; tanınmayan etiketler için `Maybe.None` döndürür.

### `PermissionDecision` ve `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied`, `scope`, `target_id` ve `policy` alanlarını gizli tutar; çağıranlar retleri `.message(self) -> Text` aracılığıyla biçimlendirir.

| Tür | Yöntem | İmza | Davranış |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `Allow` için `true`, `Deny` için `false` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `Deny` için `true`, `Allow` için `false` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | `policy: Maybe.None` ile bir ret oluşturur |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Adlandırılmış bir ilke kuralına atıf yapan bir ret oluşturur |
| `PermissionDenied` | `message` | `fn(self) -> Text` | `"permission denied: <Scope>(<target_id>)"` ile birlikte varsa kural atfını biçimlendirir |

### Yönlendirme denetimleri ve hedef-kimliği yardımcıları {#routing-checks-and-target-id-helpers}

| İşlev | İmza | Amaç |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Deyimsel `?`-uyumlu izin kapısı |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | `PermissionDenied` oluşturmadan türlendirilmiş `Allow` / `Deny` sonucu |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Hata bağlamı gerekmediğinde hızlı mantıksal denetim |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `0_u32` (Allow) veya `1_u32` (Deny) döndüren düşük düzey `@intrinsic("permission_check_wire")` |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Bir yol dizgesinin deterministik kriptografik olmayan FNV-1a 64 bit özeti |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | `"host:port"` dizgesinin ayırmasız FNV-1a 64 bit özeti |

### Yönlendirici gözlemlenebilirliği — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats`, ayırma yapmadan yönlendiriciden beş çalışma zamanı
sayacını okuyarak testlerin ve üretim denetimlerinin önbellek davranışını
doğrulamasına ve bir konak ilkesinin çalıştırılıp çalıştırılmadığını
teyit etmesine olanak tanır.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 baz puan
    stats.observed_active_policy()
}
```

`PermissionStats` beş sayaç alanını gizli tutar; dış çağıranlar bunları `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` veya ham `permission_stats_read_wire(0..=4)` aracılığıyla inceler:

| Öğe | İmza | Notlar |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Beş yönlendirici sayacının (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) anlık görüntüsünü opak bir `PermissionStats` içine alır |
| `permission_clear_stats` | `fn()` | `(scope, target_id)` karar önbelleğini korurken beş sayacın tamamını sıfırlar |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | `last_entry_hits + map_hits` döndürür |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Baz puan cinsinden önbellek isabet oranı (`0..=10000`; `total == 0` iken `0` döndürür) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `policy_invocations > 0` veya `denials > 0` olduğunda `true` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Düşük düzey `@intrinsic` sayaç seçici (`0..=4`; aralık dışı `0` döndürür) ve sıfırlama |

### Anlambilim ve tuzaklar {#semantics-and-pitfalls}

- **Varsayılan yönlendirici tümüne izin verir.** Gömücü veya konak çalışma
  zamanı açık bir ilke kurmadığı sürece `check_permission` `Result.Ok(())`
  döndürür. Bir konak ilkesi yapılandırmadan `check_permission`'ın işlemleri
  reddedeceğini varsaymayın.
- **Sıcak yol önbelleklemesi.** Aynı `(scope, target_id)` için yinelenen
  denetimler tek girdili hızlı önbelleğe veya destekleyici eşleme isabet
  eder. `permission_clear_stats()` çağrısı yalnızca sayaçları sıfırlar;
  önbelleklenmiş kararlar etkin kalır.
- **Kriptografik olmayan hedef özetleri.** `stable_path_id` ve
  `stable_address_id` hızlı deterministik önbellek anahtarları için 64 bit
  FNV-1a kullanır. Eşdeğer yolların aynı `target_id` ile eşlenmesi için
  özetlemeden önce yolları normalleştirin (`.`, `..` ve sembolik bağlantıları
  çözümleyerek).

---

## Değerler üzerindeki yetki kısıtlamaları {#capability-restrictions-on-values}

Dil, bir işleve yetki vermek yerine var olan bir değer üzerindeki kısıtlamaları
tanımlayan ayrı bir yetki kısıtlı tür biçimi olan `T with [Read, Write]`
biçimini sağlar. Bkz.
[yetki daraltma](/tr/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
ve [yetki kısıtlı türler](/tr/docs/language/types#capability-restricted-types).

Değer düzeyindeki yetki kısıtlamaları kullanıcıların kimliğini doğrulamaz
veya çalışma zamanı güvenlik etiketlerinden izin türetmez. Uygulama kodu
ayrıcalıklı işlemleri yürütmeden önce kimlik bilgilerini doğrulamalı ve
yetkilendirme ilkelerini açıkça uygulamalıdır.

## Çalışma zamanı etiketleri ve gizlilik kaldırma {#runtime-labels-and-declassification}

[`core.security.labels`](/tr/docs/stdlib/security/labels) çalışma zamanı
sınıflandırma etiketlerini sağlar. Bir `Labeled<T>`, tür düzeyinde bir etiket
parametresi yerine çalışma zamanı `Label` alanı tutar ve hiçbir `declassify`
çıkarıcısı veya otomatik denetim kancası dışa aktarmaz. `combine` geri çağrısı
ham değerleri alır ve bunları günlüğe yazmaktan veya dışa aktarmaktan
alıkonulmaz; geri çağrı yan etkilerini doğrudan inceleyin.

## Derleyici sınıflandırma ek açıklamaları {#compiler-classification-annotations}

`@classification` ve `@declassify` için derleyici işleme mekanizması hem
`core.security.permission` hem de çalışma zamanı `Labeled<T>` etiketlerinden
ayrıdır. Sınıflandırma aşağı akış gezgininde bir işlev üzerindeki `@declassify`,
o işlevin gövdesinin atlanmasına neden olur; bir `Labeled<T>` değerini açmaz,
çalışma zamanı izin denetimi gerektirmez veya veriyi yayımlamanın güvenli
olduğunu kanıtlamaz.

Olağan derleme ardışık düzeni, yükseltilmiş bir `mls_level` altında bildirim
ve bağlam sınırı denetimlerini zorunlu kılar. Çağrı sınıflandırma gezgini bu
ardışık düzene tümleştirilmemiştir ve sınıflandırma yan taşıyıcısı sözcüksel
veya içe aktarılmış imza takibi sağlamaz. Dolayısıyla bildirim denetimlerini
geçmek girişimsizliği (noninterference) kurmaz veya yordamlar arası her ifşayı
önlemez.

Ek açıklama okuyucusu ve gezgini
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
ve
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)
içinde yer alır. Güvenlik incelemesi sırasında çalışma zamanı izin
yönlendirmesini (`core.security.permission`), değer düzeyindeki yetki türlerini,
çalışma zamanı `Label` karşılaştırmalarını ve derleyici sınıflandırma ek
açıklamalarını ayrı mekanizmalar olarak ele alın.

## Ayrıca bkz. {#see-also}

- [`core.security.labels`](/tr/docs/stdlib/security/labels) — çalışma zamanı sınıflandırma etiketleri, `flows_to` ve `join`
- [`core.security.regions`](/tr/docs/stdlib/security/regions) — Tofte-Talpin bölge kalkülüsü modeli
- [Güvenlik kılavuzu](/tr/docs/guides/security) — uygulama güvenliği pratikleri
- [Yetki kısıtlı türler](/tr/docs/language/types#capability-restricted-types) — değer düzeyinde `T with [...]` tür sözdizimi
- [Öznitelik kayıt defteri](/tr/docs/reference/attribute-registry) — tanınan derleyici öznitelikleri

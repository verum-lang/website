---
sidebar_position: 13
title: "regions — Tofte-Talpin bölge kalkülüsü"
description: "Tofte-Talpin bölgelerini, yaşam süresi ortamlarını ve bölge kümelerini modellemek için cebirsel veri türleri ve kaçış denetimi işlevleri."
status: partial
status_detail: "Halka 5 (alan). core-tests/security/regions yorumlayıcı altında geçer; çalışma zamanı nesilsel arenaları core.mem.arena içinde yer alır ve yerel AOT eşliği ayrı olarak takip edilir."
locale: "tr"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/tr/docs/stdlib/security/regions"
---

# `core.security.regions` — bölge kalkülüsü {#core-security-regions-region-calculus}

**Halka 5 (`domain`) — Cebirsel Tofte-Talpin bölge kalkülüsü modeli**

## Bu modül gerçekte nedir? {#what-is-this-module-really}

Bu modül bir çalışma zamanı bölge ayırıcısı **değildir** ve otomatik bir derleyici
geçişi (pass) de **değildir**. Tofte-Talpin yaşam sürelerini, bölge kümelerini,
yaşam süresi ortamlarını ve kaçış sağlamlığı denetimini programatik olarak
*modellemenize* olanak tanıyan sıradan Verum veri türlerinden ve saf işlevlerden
oluşan bağımsız bir **cebirsel araç setidir**.

Gerçek çalışma zamanı bump-pointer ayırıcısı **[`core.mem.arena`](/tr/docs/stdlib/mem)**
(`GenerationalArena`) içinde yer alır ve Weft'in istek başına arena havuzu
[`core.net.weft.arena_pool`](/tr/docs/stdlib/net/weft/overview) (`ArenaPool`)
içindedir. `core.security.regions` bunun eşlik eden cebirsel modelidir — bölge
kümeleri hakkında açık değerler olarak akıl yürüten analizler, testler, DSL'ler
ve özel doğrulama araçları için kullanışlıdır.

### İkisi de "bölge" olarak adlandırılan iki farklı şey {#two-things-that-both-get-called-regions}

| Kavram | Neresi | Ne olduğu |
|---|---|---|
| **Çalışma zamanı nesilsel arena** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Nesil artışı yoluyla O(1) toplu geçersiz kılmaya sahip canlı bir bump-pointer ayırıcısı. Çalışma zamanında kullanılır. |
| **Bölge kalkülüsü modeli** | `core.security.regions` (bu modül) | Sıradan çalışma zamanı veri türleri olarak Tofte-Talpin cebiri: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` ve `check_no_escape`. |

Sıradan uygulama kodu yazıyorsanız ve arena ile ayrılmış bir kapsam
istiyorsanız, [`core.mem.arena`](/tr/docs/stdlib/mem) içindeki çalışma zamanı
ayırıcılarını veya [Weft'in `arena_pool` modülünü](/tr/docs/stdlib/net/weft/overview)
kullanın.

Bölge türüne sahip değerleri modelleyen ve kaçış koşullarını açıkça denetleyen
bir statik analizci, DSL veya test düzeneği geliştiriyorsanız, bu modül bu veri
yapılarını sağlar.

## Hızlı başlangıç {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // Çağıran ortamı ρ ve σ bölgeleriyle başlar, ardından iç τ bölgesine girer.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Bileşik bir değer hem ρ hem de τ bölgesine bağımlıdır.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // inner_env içinde güvenlidir (τ hâlâ canlıdır), ancak outer_env ortamına dönüşte reddedilir.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin kalkülüsü — 30 saniyelik hatırlatma {#tofte-talpin-calculus-30-second-refresher}

Bir bölge kalkülüsünde her bellek ayırma bir *bölge* adıyla etiketlenir ve
referanslar hiçbir zaman hedeflerinin sahibi olan bölgeden daha uzun yaşayamaz.
İlk kez Tofte ve Talpin (1997) tarafından ML için ortaya konan klasik kalkülüs
üç kavram etrafında döner:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // ρ bölgesi burada serbest bırakılır
```

1. **Yaşam süreleri (Lifetimes)** — bölgeler için sembolik adlar (`ρ`, `σ`, …).
2. **Bölge kümeleri** — bir türün bağımlı olduğu bölgeler.
3. **Kaçış denetimi** — türü `ρ` bölgesine bağımlı olan döndürülen bir değer,
   yalnızca çağıranın ortamı `ρ`'yi içerdiğinde geçerlidir.

`core.security.regions` bu kavramların her birini sıradan Verum türleri olarak
temsil eder. Verum'un kendisi `letregion` sözdizimini veya derleyici tarafından
zorlanan bir `@lifetime` bölge geçişini **sunmaz**; `check_no_escape` çağrıları
analiz kodunuz tarafından yapılan açık kütüphane çağrılarıdır.

---

## API {#api}

Dört kayıt türünün tamamı (`Lifetime`, `LifetimeSet`, `LifetimeEnv` ve
`LifetimeType`) ile `EscapeVerdict.Escape`, alanlarını aşağıdaki kurucu ve
küme işlemi yardımcılarının yanında `public` olarak açar.

### Yaşam süreleri ve bölge kümeleri {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Soyut bir bölge — adlandırılmış bir yaşam süresi.
public type Lifetime is { public name: Text };

/// Adından bir yaşam süresi oluşturur.
public fn region(name: Text) -> Lifetime;

/// Bir List<Lifetime> ile desteklenen bölge kümesi.
/// `region_set_union` ve `region_env_push` ekleme sırasını korur ve ada göre tekilleştirir.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Yaşam süresi ortamları — "şu anda hangi bölgeler kapsamda" {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Kapsama yeni bir bölge ekler — bir bölge kapsamına girmeyi modeller.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Yaşam süresi türüne sahip değerler {#lifetime-typed-values}

```verum
/// Bağımlı olduğu bölgeler kümesiyle eşleştirilmiş bir tür.
/// `payload` yazdırılabilir bir gösterimdir ("List<Int>", "Tree"),
/// modelin analiz edilen tür sisteminden bağımsız kalması için Text olarak tutulur.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Kaçış denetimi — sağlamlık kapısı {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Türün bağımlı olduğu her bölge çağıranın ortamında bulunuyorsa Ok döndürür.
/// Escape, sorunlu bölgeyi ve onu kapsam dışına taşıyacak türü bildirir.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

İç içe kapsamlara giriş ve çıkışı modellemek için `region_env_push` ile `region_set_union` işlevlerini ([Hızlı başlangıç](#quick-start) bölümünde gösterildiği gibi) birleştirin ya da bir çarpım türünün bölge kümesini bileşen bölge kümelerinin birleşimi olarak hesaplayın.

---

## Bunu doğrudan ne zaman kullanırım? {#when-do-i-use-this-directly}

Uygulama kodu `core.security.regions` modülünü nadiren doğrudan çağırır.
Geçerli doğrudan kullanımlar şunlardır:

- **Bölge kaçışlarını modelleyen bir analiz veya doğrulama aracı yazmak** —
  `LifetimeType` değerlerini hesaplayın ve `check_no_escape` sorgulayın.
- **Kullanıcı alanında soyut bölge kapsamlarını izleyen bir DSL gerçekleştirmek**.
- **Eğitsel veya biçimsel yöntem çalışmaları** — Verum'da Tofte-Talpin kaçış
  yüklemleriyle denemeler yapmak.

Günlük arena destekli kapsamlı bellek ayırma için
[`core.mem.arena`](/tr/docs/stdlib/mem) (`GenerationalArena`) veya
[`core.net.weft.arena_pool`](/tr/docs/stdlib/net/weft/overview) (`ArenaPool`)
kullanın.

---

## CBGR ve bellek arenalarıyla ilişkisi {#relationship-to-cbgr-and-memory-arenas}

Verum'un canlı bellek güvenliği disiplinleri CBGR (yetki tabanlı nesil referansları)
üç referans katmanı artı çalışma zamanı nesilsel arenalarıdır — bu cebirsel
modülden ayrıdır:

| Mekanizma | Deref başına maliyet | Güvence |
|---|---|---|
| Varsayılan [CBGR](/tr/docs/language/cbgr) (`&T`) | < 15 ns tasarım bütçesi (tipik olarak 1–2 ns) | Keyfi yaşam süreleri boyunca çalışma zamanı nesil+çağ güvenliği |
| Yükseltilmiş `&checked T` | 0 ns | Kaçış analizi (escape analysis) ile kanıtlanan derleme zamanı kaçışsızlığı |
| Ham `&unsafe T` | 0 ns | Çağıran tarafından garanti edilen güvenlik; açık kaçış kapısı |
| `core.mem.arena.GenerationalArena` | O(1) toplu sıfırlama | Çalışma zamanında nesil denetimli bump-pointer arenası |
| `core.security.regions` (bu modül) | Açık çağrı | Kütüphane düzeyinde Tofte-Talpin veri modeli; derleyici tarafından örtük olarak zorlanmaz |

`'a` gibi yaşam süresi belirteçleri okunabilirlik veya geçiş için işlev
imzalarında ayrıştırılır, ancak derleyici tarafından atılır ve bölge denetimini
tetiklemez. Askıda kalan referansları (dangling references) önlemek için tek başına
yaşam süresi sözdizimine veya `core.security.regions` türlerine güvenmeyin — `&T`,
`&checked T` ve nesilsel arenalara güvenin.

---

## Güvenlik açısı — bölgeler neden `core.security` içinde yer alır {#security-angle-why-regions-live-in-core-security}

Kapsamlı arenalar ve kaçış akıl yürütmesi, yinelenen bir bellek yeniden kullanım
sızıntısı sınıfını ele alır:

1. **Kapsam içi temizleme.** İstek başına bir `GenerationalArena`'yı sıfırlamak,
   eski tanıtıcıların başka bir isteğin belleğini okuması yerine nesil denetimlerinde
   başarısız olması için neslini ilerletir.
2. **Açık kaçış modelleme.** `core.security.regions` üzerine kurulu araçlar,
   akışı kabul etmeden önce istek kapsamlı bölgelerle etiketlenmiş bir değerin
   daha uzun ömürlü bir ortama geçip geçmeyeceğini denetleyebilir.
3. **Net sorumluluk ayrımı.** Çalışma zamanı arenaları bellek ayırma ve
   geçersiz kılmayı gerçekleştirir; `core.security.regions` ise
   [`core.security.labels`](/tr/docs/stdlib/security/labels) yanında soyut kaçış
   yüklemini sağlar.

---

## Dosya yerleşimi {#file-layout}

| Dosya | Rol |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin cebirsel modeli (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## İlgili modüller {#related-modules}

- [`core.mem.arena`](/tr/docs/stdlib/mem) — çalışma zamanı bump-pointer
  ayırıcısı (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/tr/docs/stdlib/net/weft/overview) — `GenerationalArena`
  üzerinde istek başına arena havuzu.
- [`labels`](/tr/docs/stdlib/security/labels) — bellek bölgelerinden ayrı
  olarak çalışma zamanı sınıflandırma etiketleri ve açık akış karşılaştırmaları.
- [`language/cbgr`](/tr/docs/language/cbgr) — üç katmanlı referans güvenliği modeli.

## Kaynakça {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — özgün makale.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based
  memory management in Cyclone" (2002) — Cyclone'un bölge sistemi.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on
  region-based memory management" (2004).

---
sidebar_position: 7
title: Betik modu
description: "Tek dosyalık, sıfır şablon kodlu Verum betikleri; satır içi değerlendirme, talep odaklı önyükleme (prelude), çıkış kodu yayılımı, ayrıntılı izinler ve yorumlayıcı veya yerel AOT yürütme."
locale: "tr"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/tr/docs/getting-started/script-mode"
---

# Betik modu {#script-mode}

Verum betikleri, üst düzey deyimler içeren tek `.vr` dosyalarıdır.
Bir `verum.toml`, açık bir `fn main()` veya tekrarlayan `mount` şablon kodu
olmadan dilin tam tür sistemini, bellek modelini ve standart kütüphanesini
kullanırlar.

Bu sayfa, betik modunun neleri desteklediğini, Verum betiklerinin nasıl yazılacağını
ve çalıştırılacağını ve ayrıştırıcı, CLI ile çalışma zamanı tarafından uygulanan
sözleşmeyi belgeler.

---

## Hızlı başlangıç {#quick-start}

Bu tek başına dosyayı `squares.vr` olarak kaydedin ve doğrudan
`verum run squares.vr` ile çalıştırın — herhangi bir `Verum.toml` bildirimi
gerekmez:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Kaynak biçimi ve yürütme arka ucu {#two-execution-roles-three-invocation-modes}

Verum, bir `.vr` kaynağının üstlenebileceği iki **rol** arasında ayrım yapar:

- Bir **Verum uygulaması**, `fn main()` bildirir ve betik üst bilgisi içermez.
  Yorumlayıcıda çalışır (`verum run file.vr`) veya yerel bir ikili dosyaya
  derlenir (`verum run --aot file.vr` / `verum build file.vr`).

- Bir **Verum betiği**, 0. baytta bir `#!` shebang satırıyla (UTF-8 BOM toleranslı)
  veya satır içi PEP-723 tarzı bir `// /// script` üst veri bloğuyla başlar.
  Üst düzey deyimler, sentezlenmiş bir giriş sarmalayıcısı aracılığıyla kaynak
  sırasıyla yürütülür. Bir shebang çalıştırılabilir dosyası açık bir giriş
  fonksiyonunu tercih ettiğinde, betik üst düzey deyimler olmadan `fn main()`
  de bildirebilir.

Yürütme arka ucu, bu girişin VBC (Verum bayt kodu) yorumlayıcısında (Katman 0)
mı yoksa derlenmiş yerel bir ikili dosya (Katman 1 AOT) olarak mı çalışacağını
seçer:

| Arka uç | Kaynak biçimi | Çağrı | Sinyal |
|---|---|---|---|
| **Yorumlayıcı** | Uygulama | `verum run file.vr [-- args…]` | `fn main()` (senkron veya asenkron) |
| **AOT** | Uygulama | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Yorumlayıcı** | Betik | `verum file.vr [args…]` *veya* `./file.vr` | 0. baytta `#!` shebang |
| **Yorumlayıcı** | Betik | `verum run [--interp] file.vr [-- args…]` | `#!` veya `// /// script` |
| **AOT** | Betik | `verum run --aot file.vr [-- args…]` | `#!` veya `// /// script` |
| **Bağımsız ikili dosya** | Betik | `verum build file.vr` | `#!` veya `// /// script` |
| **Satır içi / Stdin** | Betik | `verum -e '<code_or_expr>'` / `verum -` | Örtük betik modu |
| **İzleme** | Betik | `verum watch file.vr [--aot] [--clear] [-- args…]` | Kaydedildiğinde yeniden çalışır |

Shebang satırı olmayan bir `.vr` dosyası yalın `verum file.vr` kısayolunu
kullanamaz; yalın biçimde çağrıldığında doğrudan bir kurtarma uyarısı yazdırır:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## İlk betiğiniz {#your-first-script}

Bunu `hello.vr` olarak kaydedin ve çalıştırılabilir hale getirin:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # İşletim sistemi shebang yürütmesi
verum hello.vr              # yalın çağrı (Katman 0, önbelleğe alınmış VBC)
verum run --aot hello.vr    # yerel ikili dosya (Katman 1, execve ile önbelleğe alınmış AOT)
verum build hello.vr        # bağımsız yerel çalıştırılabilir dosya
```

(`verum build` üzerinde `-o <FILE>`, `--emit-obj` veya `--emit-asm` ile son çıktılar için ayrılmıştır; bağımsız bir yerel çalıştırılabilir dosya derlemek, `verum build` tarafından yazdırılan varsayılan çıktı yoluna yazar.)

Derlenen bayt kodu `~/.verum/script-cache/` içinde (otomatik LRU çıkarma ile
LZ4 sıkıştırmalı olarak), derlenen yerel ikili dosyalar ise
`~/.verum/script-aot-cache/` içinde önbelleğe alınır. Her iki önbellek de giriş
kaynağını, derleyici kimliğini, yürütme bayraklarını, izin ilkesini, dil
özelliklerini, gömülü standart kütüphane özetini (digest) ve her geçişli yerel
bağımlılığı karma değerine (hash) dahil eder.

---

## Satır içi değerlendirme ve standart girdi (stdin) {#inline-eval-and-stdin}

Hızlı tek satırlık ifadeler ve kabuk boru hatları için kodu doğrudan `-e` /
`--eval` ile geçirin veya kaynağı `-` üzerinden yönlendirin:

```bash
verum -e '21 * 2'                        # saf ifadeler otomatik yazdırılır: 42
verum -e 'let x = 21; print(x * 2)'      # çok deyimli betikler olduğu gibi çalışır
echo 'print(f"sum={6 * 7}");' | verum -  # betiği standart girdiden oku
```

Satır içi `-e` ve `-` çağrıları, geçici dosyalar oluşturmadan veya disk
üzerindeki betik önbelleğini kirletmeden bellekte yürütülür; geçerli çalışma
dizininde bir `verum.toml` bulunup bulunmamasından bağımsız olarak `<eval>`
veya `<stdin>` altında 1 tabanlı kesin satır numaraları bildirir.

---

## Sıfır şablon kodlu, talep odaklı betik önyüklemesi (prelude) {#script-prelude}

Betikler günlük betik yazma görevleri için basmakalıp `mount` bildirimlerine
ihtiyaç duymaz. Bir betik aşağıdaki bağlanmamış tanımlayıcılardan herhangi birine
başvurduğunda derleyici, kullanılmayan modüller için sıfır ek yükle ve
kütüphane `core.prelude` yapısını hiç kirletmeden yalnızca kullanılan seçici
`mount` bildirimlerini otomatik olarak enjekte eder:

- **Süreç ve ortam**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Dosyalar ve yollar**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Veri, metin ve kabuk**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Zaman ve HTTP**: `Duration`, `Instant`, `Http1Client`

Kullanıcı bildirimleri, açık `mount` deyimleri ve üst düzey `let` bağlamaları
her zaman önceliğe sahiptir ve önyükleme (prelude) adlarını temiz biçimde
gölgeler.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Üst düzey ifadeler, `?` yayılımı ve `sh#` değişmezleri {#top-level-statements}

Betik modunun içinde deyimler ve bildirimler kaynak sırasıyla serbestçe bir
arada kullanılır:

```verum
#!/usr/bin/env verum

// 1. let bağlamaları ve üst düzey `?` hata yayılımı (Result veya Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. ${expr} üzerinde otomatik POSIX kaçışıyla kabuk komutu değişmezleri.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Üst düzey defer / errdefer ve unsafe blokları.
defer print("(cleanup ran)");

// 4. Deyimlerle birlikte yardımcı bildirimler.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **Üst düzey `?`**: Betiklerde bir dönüş türü bildirmeden hem `Result<T, E>`
  hem de `Maybe<T>` üzerinde çalışır. `Err(e)` veya `None` durumunda hem
  Katman 0 hem de Katman 1 AOT hata yükünü `stderr` çıktısına yazdırır ve
  sıfır olmayan bir çıkış durumuyla sonlanır.
- **Kapsamlı `await` algılama**: Bir betik yalnızca üst düzeyde `await`
  göründüğünde asenkron hale gelir. Bir `async { ... }` bloğu, kapanış
  (closure) veya `async fn` bildirimi içinde yuvalanmış `await`, üst düzey
  betiği asenkron olmaya zorlamaz.
- **Kabuk değişmezleri (`sh#"..."`)**: Her `${expr}` ara değeri (interpolation),
  bir `ShellCommand` oluşturulmadan önce `Escaper.posix` aracılığıyla otomatik
  olarak kabuk için kaçışlanır. Yalnızca güvenilir kabuk sözdizimini kasıtlı
  olarak eklerken `$unsafe{expr}` kullanın.

---

## Çıkış kodları {#exit-codes}

Bir betiğin sonundaki kuyruk (tail) değeri, Katman 0 ve Katman 1 AOT'de süreç
çıkış durumunu özdeş biçimde denetler:

### Kural 1 — sondaki `Int` çıkış kodu olur {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### Kural 2 — sondaki `Bool` Unix kuralını izler {#rule-2-tail-bool-follows-unix-convention}

`true` `0` (başarı) ile; `false` `1` (başarısızlık) ile çıkar:

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Kural 3 — diğer her şey `0` ile çıkar {#rule-3-anything-else-exits-0}

Betik paniklemedikçe, `?` aracılığıyla bir başarısızlık yaymadıkça veya
`exit(code)` çağırmadıkça `Unit` (`()`), `Float`, `Text` ve yapılandırılmış
değerler `0` ile çıkar.

---

## Satır içi üst veri (`// /// script`) ve `[profile]` {#frontmatter}

Betikler, isteğe bağlı shebang satırının hemen ardından (veya shebang olmayan
bir dosyanın en başında) `// /// script` … `// ///` satır yorumlarının içine
TOML üst verisi gömebilir:

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Tanınan alanlar:

- `verum`: Minimum Verum araç zinciri sürüm gereksinimi (yürütmeden önce
  denetlenen semver belirtimi).
- `dependencies`: Kısa biçimde (`"json@1"`) veya uzun biçimli tablolarda
  (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`)
  satır içi cog bağımlılıkları. Yerel `path` bağımlılıkları ayrıca üzerine
  gelme (hover), tamamlama, tanılama ve tanıma gitme özellikleri için
  `verum lsp` tarafından otomatik olarak çözümlenir.
- `permissions`: Çalışma zamanı tarafından uygulanan ayrıntılı yetki izinleri.
- `edition`: Dil sürümü (edition) dizesi (bilgilendirme amaçlı).
- `[profile]`: Betik başına yürütme varsayılanları (`tier = 0 | 1`,
  `opt-level = 0..=3`,
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  `tier = 1` ayarlamak, `--aot` geçirmeden önbelleğe alınmış Katman 1 AOT
  yürütmeyi otomatik olarak seçer.
- `[run]`: `permissions` ve CLI `--allow` bayraklarıyla birlikte birleştirilen
  `default-permissions = [...]` dahil çalışma zamanı varsayılanları.

---

## İzleme modu {#watch-mode}

Bağımsız bir betiği, dosyası veya kardeş `.vr` dosyaları her değiştiğinde
otomatik olarak yeniden çalıştırmak için `verum watch` kullanın:

```bash
verum watch deploy.vr --clear               # Katman 0 yorumlayıcı
verum watch bench.vr --aot -- --iterations 5 # İletilen argümanlarla Katman 1 AOT
```

---

## Doğrulanmış bir dilde neden betikler {#why-scripts-in-a-verified-language}

Verum betikleri derlenmiş uygulamalarla aynı güvenceleri devralır:

- **İyileştirme türleri**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  betik G/Ç gerçekleştirmeden önce denetlenir.
- **Bellek güvenliği**: Üç katmanlı CBGR (**Yetki Tabanlı Nesil Referansları**),
  varsayılan `&T` referanslarını `< 15 ns` denetim bütçesiyle korurken
  `&checked T` `0 ns` ek yükle statik olarak güvenli doğrulanır.
- **Hesaplama özellikleri ve açık bağlamlar**: Derleme zamanı özellikleri
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) ve açık `using [...]`
  bağımlılık bağlamları betiklerde ve ikili dosyalarda özdeş biçimde çalışır.
- **Tam standart kütüphane**: JSON, TOML, HTTP, SQLite, düzenli ifadeler
  (regex), glob, kabuk DSL'leri ve yapılandırılmış eşzamanlılık yuvaları
  (nurseries) kutudan çıktığı haliyle kullanılabilir.
- **Aynı biçimsel doğrulayıcı**: Bir betik içindeki fonksiyona `@verify(formal)`
  ekleyin; bir kütüphaneyi denetleyen aynı doğrulama boru hattı betiğin
  sözleşmelerini doğrular.

---

## Betikleri izinlerle yalıtma (sandboxing) {#sandboxing-scripts-with-permissions}

CLI, çalışma zamanı ve yerel geçitler genelinde açık izin yetkilerini uygular.
Ne ön bilgi (frontmatter) `permissions` alanı ne de CLI izin bayrağı içeren bir
kaynak kısıtlamasız yürütmeyi korur. Açık `permissions = []`,
`default-permissions = []` veya `--deny-all`, sıfır yetkili bir tümünü reddet
(deny-all) ilkesi kurar.

### Yetkileri bildirme {#declaring-grants}

Her yetkinin bir **türü** ve isteğe bağlı virgülle ayrılmış bir **hedef
listesi** vardır:

| Tür | Anlamı | Hedeflenebilir |
|---|---|---|
| `fs:read` | Dosyaları ve üst verileri oku | Evet (`fs:read=./data`) — sözcüksel `..` normalleştirmeli yol öneki |
| `fs:write` | Dosyaları yaz, oluştur, yeniden adlandır veya kaldır | Evet (`fs:write=./out`) — `fs:read` yetkisinden ayrıdır |
| `net` | TCP/UDP/HTTP giden bağlantı ve dinleme | Evet (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Ortam değişkenlerini oku, listele (`env.vars()`) ve değiştir | Evet (`env=PATH,APP_MODE`) |
| `run` | Alt süreçler ve kabuk komutları başlat | Evet (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Ham FFI / sistem çağrısı sınırları | Evet (sembol adı) |
| `time` | Ayrıcalıklı saat değişikliği | Hayır (yalnızca genel kapsamlı) |
| `random` | Konak CSPRNG tohumlama | Hayır (yalnızca genel kapsamlı) |

Dosya sistemi yetkileri katı okuma-yazma ayrımı ve sözcüksel yol
normalleştirmesi uygular: `fs:read=./data` yetkisi vermek `./data/file.txt`
dosyasını okumaya izin verir, `./data/file.txt` dosyasına yazmayı reddeder ve
`./data/../secret.txt` gibi yol geçişi kaçışlarını engeller. Ortam yetkileri
`env.vars()` listelemesini filtreler ve hem okumaları (`var`, `var_opt`) hem
de değişiklikleri (`set_var`, `remove_var`) denetler.

### CLI geçersiz kılmaları {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # salt okunur önek yetkisi ekle
verum run --allow=env=APP_MODE script.vr      # tek bir ortam anahtarına yetki ver
verum run --deny-all script.vr                # her yetkiyi reddet
verum run --allow-all script.vr               # her kapsama yetki ver
verum script.vr                               # ön bilgi (frontmatter) ilkesini kullan
```

CLI `--allow` bayrakları ön bilgi yetkilerini genişletir. `--deny-all` ve
`--allow-all` birbirini dışlayan geçersiz kılmalardır. İzin modu ve yetkiler
hem VBC hem de AOT önbellek anahtarlarına karıştırılır; böylece kısıtlı bir
çalıştırma hiçbir zaman kısıtlanmamış bir önbellek girdisini yeniden kullanmaz.

### Yaptırım: katmanlar arasında aynı ilke modeli {#enforcement-same-policy-model-across-tiers}

* **Yorumlayıcı (Katman 0)**: Bir `PermissionRouter`, sıcak yol
  `(scope, target_id)` önbelleğinin arkasında hem karma anahtarlı
  (`PermissionAssert` / ham sistem çağrısı) hem de yapılandırılmış dize hedefli
  (`check_target`) ilkeleri denetler. Reddedilen dosya sistemi, ağ ve kabuk
  işlemleri türlendirilmiş `PermissionDenied` hataları döndürür; reddedilen
  ortam veya ham sistem çağrısı denetimleri izin reddedildi (permission-denied)
  paniği yükseltir.

* **AOT (Katman 1)**: Çözümlenen ilke derleme zamanında yerel ikili dosyaya
  işlenir. Koşulsuz olarak izin verilen `PermissionAssert` noktaları tamamen
  elenir; reddedilen noktalar koşulsuz bir hata sonlandırmasına indirgenir;
  belirli hedef yetkileri ise kompakt hedef kimliği denetimlerine indirgenir.

### Yaptırım sınırları {#enforcement-limits}

Betik izinleri, işletim sistemi düzeyinde bir kapsayıcı (container) veya
çekirdek korumalı alanı (sandbox) değil, bir dil çalışma zamanı yetki
katmanıdır. Çalışma zamanı sınır tablosunun dışındaki sınıflandırılmamış ham
FFI sembolleri FFI geçidini atlar ve `Memory` ile `Cryptography` kapsamları
varsayılan olarak açık kalır. Gömülü `Engine`, derlenmiş `Session` ve
yuvalanmış `World` yürütme yolları yetki devrini bağımsız olarak yönetir.
Güvenilmeyen kod için Verum betik izinlerini işletim sistemi düzeyinde
yalıtımla (kapsayıcılar, seccomp veya macOS sandbox profilleri) birleştirin.

### İletişim biçimi sözleşmesi {#wire-format-contract}

Yorumlayıcı ve yerel arka uç, `PermissionAssert` için kararlı bir bayt etiketi
eşlemesini paylaşır:

| Bayt | Kapsam |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Bilinmeyen baytlar (`>= 11`), hatalı biçimlendirilmiş çağrı noktalarının daha
güçlü denetim altında kapalı olarak başarısız olması (fail closed) için
`Syscall` kapsamına indirgenir.

---

## Sözleşme {#the-contract}

1. **Açık betik sinyali**: 0. baytta bir `#!` shebang satırı (BOM toleranslı),
   satır içi bir `// /// script` ön bilgi bloğu veya açık satır içi/stdin modu
   (`verum -e` / `verum -`), betik ayrıştırmasını etkinleştirir.
2. **Uygulamalardan temiz ayrım**: Betik üst bilgisi olmayan kütüphane ve
   uygulama modülleri sıfır sarmalayıcı ek yüküyle etkilenmeden kalır.
3. **Katman denkliği**: Yorumlayıcı (Katman 0) ve yerel AOT (Katman 1); giriş
   çözümlemesi, çıkış kodları, üst düzey `?` hata işleme, `sh#` kaçışı ve
   önbellek geçersiz kılma konularında uzlaşır.

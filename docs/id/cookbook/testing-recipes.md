---
sidebar_position: 35
title: Resep pengujian
description: "Dokumentasi Verum: Resep pengujian."
locale: "id"
canonicalId: "cookbook/testing-recipes"
canonicalSha256: "64ea0a0976ba797d"
slug: "/id/docs/cookbook/testing-recipes"
---

# Resep pengujian {#testing-recipes}

Cuplikan singkat siap salin-tempel untuk pola pengujian yang paling sering
muncul. Untuk penjelasan lebih panjang lihat **[Panduan → Praktik terbaik
pengujian](/id/docs/guides/testing-best-practices)**.

## Mulai cepat {#quick-start}

Verifikasi invarian bolak-balik encode/decode menggunakan fungsi bawaan Verum `assert`,
`assert_eq`, dan `assert_ne` (tanpa akhiran makro `!`):

```verum
fn encode_pair(a: Int, b: Int) -> Text {
    f"{a}:{b}"
}

fn decode_pair(s: &Text) -> Maybe<(Int, Int)> {
    let parts = s.split(":");
    if parts.len() != 2 {
        return Maybe.None;
    }
    let a = parts[0].parse_int().ok()?;
    let b = parts[1].parse_int().ok()?;
    Maybe.Some((a, b))
}

fn main() {
    let encoded = encode_pair(7, 42);
    assert_eq(encoded, "7:42");
    assert_ne(encoded, "42:7");
    let decoded = decode_pair(&encoded).unwrap();
    assert_eq(decoded.0, 7);
    assert_eq(decoded.1, 42);
    assert(decode_pair(&"invalid").is_none());
    print(f"testing ok: {encoded}");
}
```

## Lembar contekan atribut dan asersi {#testing-cheat-sheet}

| Konstruksi | Tujuan |
|---|---|
| `@test` | Uji unit atau integrasi yang ditemukan di bawah `tests/*.vr` |
| `@test_case(a, b, expected)` | Baris uji berbasis tabel yang terparametrisasi |
| `@property` | Uji properti acak (bawaan `256` kasus + *shrinking*) |
| `@should_panic` / `@ignore("reason")` | Pemeriksaan panic yang diharapkan / pengujian yang disematkan sementara |
| `assert(cond)` / `assert_eq(a, b)` / `assert_ne(a, b)` | Asersi bawaan (tanpa akhiran `!`) |
| `assert_approx_eq(left, right, eps)` | Asersi toleransi titik-mengambang posisional |

## Properti bolak-balik (encode → decode = identitas) {#round-trip-property-encode-decode-identity}

```verum
mount tx.{encode, decode};

@property
fn encode_decode_round_trip(v: Int) {
    let bytes = encode(v);
    let back = decode(&bytes).unwrap();
    assert_eq(back, v);
}
```

Gunakan pola ini untuk setiap serialisator: JSON, BSON, Protobuf, format biner
buatan Anda sendiri. Kerangka pengujian akan mengirimkan bilangan negatif, MAX, MIN, dan kasus tepi
secara gratis.

## Hukum aljabar {#algebraic-laws}

```verum
@property fn add_commutative(a: Int, b: Int)              { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int)      { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                         { assert_eq(a + 0, a); }
@property fn mul_distributes(a: Int, b: Int, c: Int)      { assert_eq(a * (b + c), a * b + a * c); }
```

Identitas aljabar adalah uji properti paling murah di dunia —
dan langsung menangkap regresi akibat refaktor.

## Diferensial model referensi {#reference-model-differential}

```verum
mount my_sort.{quicksort};
mount core.collections.{List};

@property
fn matches_stdlib_sort(xs: List<Int>) {
    let mine = quicksort(xs.clone());
    let mut expected = xs.clone();
    expected.sort();                    // pustaka standar — tepercaya (mengurutkan di tempat)
    assert_eq(mine, expected);
}
```

Uji kode Anda terhadap referensi yang lambat namun jelas benarnya. Perbedaan hasil adalah
bug; properti ini mencakup seluruh ruang masukan.

## Masukan terbatas berbasis penyempurnaan {#bounded-refinement-driven-inputs}

```verum
mount core.base.Bytes;

fn buffer_for(len: Int{ 0 <= it && it <= 8192 }) -> Bytes {
    let mut buf: List<Byte> = List.with_capacity(len);
    for _ in 0..len {
        buf.push(0 as Byte);
    }
    buf
}

@property
fn buffer_size_matches_request(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = buffer_for(len);
    assert_eq(buf.len(), len);
    assert(buf.capacity() >= len);
}
```

Generator membaca penyempurnaan dan tetap berada di dalam `[0, 8192]`; penyusut (shrinker)
juga mematuhi batas tersebut. Tidak perlu fungsi pembantu `gen_len_in_range(...)`.

## Idempotensi {#idempotence}

```verum
@property
fn normalize_is_idempotent(s: Text) {
    let n1 = normalize(&s);
    let n2 = normalize(&n1);
    assert_eq(n1, n2);
}
```

Apa pun yang seharusnya mengerucut ke bentuk kanonik: penyeragaman huruf (case folding),
normalisasi URL, kanonikalisasi JSON, penyederhanaan AST.

## Pasangan invers {#inverse-pairs}

```verum
@property fn parse_unparse(t: Text) {
    if let Result.Ok(ast) = parse(&t) {
        // parse(unparse(parse(t))) == parse(t) — bolak-balik melalui AST
        let again = parse(&unparse(&ast)).unwrap();
        assert_eq(ast, again);
    }
}
```

Kapan pun Anda memiliki `f` dan `f_inv`, properti `f_inv(f(x)) == x`
(atau `f(f_inv(y)) == y`) adalah cakupan uji gratis.

## Uji asinkron dengan batas waktu {#async-test-with-timeout}

```verum
mount core.async.timer.{timeout};

@test
async fn fetch_completes_quickly() {
    let result = timeout(100.millis(), fetch_user(42)).await;
    let user = assert_ok(result);
    assert_eq(user.name, "Alice");
}
```

Pelari uji menangani `async fn` secara otomatis; pengaturan manifes
`[test].timeout_secs` menjadi pagar pengaman terluarnya.

## Konteks tiruan (DI) {#mocked-context-di}

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, Logger, QueryRow};

type Order is { id: OrderId, customer: Text };

implement Order {
    fn from_row(row: &QueryRow) -> Result<Order, Error> {
        let raw_id = row.get_index(0)
            .ok_or_else(|| Error.new("missing order id column"))?;
        let id_num = raw_id.parse_int()
            .map_err(|e| Error.new(f"invalid order id: {e}"))?;
        let customer = row.get_index(1)
            .ok_or_else(|| Error.new("missing customer column"))?;
        Result.Ok(Order { id: OrderId(id_num), customer: customer.clone() })
    }
}

fn process_order(id: OrderId) -> Result<Order, Error> using [Database, Logger] {
    Logger.info(f"processing {id}");
    let result = Database.query(
        "select id, customer from orders where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"order {id} not found"))?;
    Order.from_row(&row)
}

@test
fn process_logs_and_returns_order() {
    let mock_db  = FakeDatabase.with_rows([("0042", "alice")]);
    let mock_log = RecordingLogger.new();
    provide Database = mock_db, Logger = &mock_log {
        let o = process_order(OrderId(42)).unwrap();
        assert_eq(o.id, OrderId(42));
        assert_contains(&mock_log.entries(), &"processing");
    }
}
```

Blok `provide Ctx = value { ... }` membatasi cakupan tiruan (mock); pengkabelan produksi
dipulihkan saat keluar. Apa pun yang `using [X]` di produksi menjadi dapat disuntikkan dalam
pengujian.

## Menguji jalur panic {#testing-a-panic-path}

```verum
mount core.base.panic.{catch_unwind, PanicInfo};

fn withdraw(balance: Int, amount: Int) -> Int {
    if amount > balance { panic("insufficient funds"); }
    balance - amount
}

@test
fn withdrawing_more_than_the_balance_panics() {
    let r: Result<Int, PanicInfo> = catch_unwind(|| withdraw(50, 100));
    assert(r.is_err());

    // Polaritas sebaliknya, di dalam pengujian yang sama: penarikan yang sah TIDAK boleh
    // tertangkap. Pemeriksaan satu sisi akan tetap lolos terhadap
    // `catch_unwind` yang selalu menjawab `Err`.
    let ok: Result<Int, PanicInfo> = catch_unwind(|| withdraw(100, 40));
    assert(ok.is_ok());
}
```

`catch_unwind` mengembalikan `Result<T, PanicInfo>` — tidak pernah
`Result<T, Text>` — sehingga Anda dapat memeriksa `PanicInfo` yang tertangkap
dan memverifikasi jalur yang panik maupun tidak panik. Untuk asersi sederhana
yang mengembalikan `Unit` dan hanya perlu memastikan terjadinya panic,
`core.base.panic.assert_panics(f)` mendelegasikan langsung ke `catch_unwind(f)`
dan gagal jika `f` kembali secara normal.

:::caution{title="Dua jebakan saat menangkap panic"}
**Trap runtime bukanlah panic.** `catch_unwind(|| { let _ = 10 / 0; })`
TIDAK mengembalikan `Err` — pembagian dengan nol langsung membatalkan eksekusi dengan
`Division by zero` sebelum unwind dimulai. Hanya `panic(…)` eksplisit
(dan fungsi pembantu asersi yang dibangun di atasnya, termasuk `assert` dan
`unreachable`) yang dapat ditangkap.

**Badan closure yang berakhir dengan pernyataan.** Dengan generik
`catch_unwind<T, F: fn() -> T>`, closure yang badannya diakhiri titik koma
(`|| { something_bad(); }`) dapat gagal menyimpulkan `T = Unit`. Akhiri blok
dengan `()` eksplisit, atau tulis badannya sebagai ekspresi —
`|| something_bad()`.
:::

## Regresi terparameter {#parametrised-regression}

```verum
@test
@test_case("",        true)
@test_case("a",       true)
@test_case("ab",      false)
@test_case("aba",     true)
@test_case("racecar", true)
@test_case("hello",   false)
@test_case("É̀É̀É̀",  true)        // bug Unicode historis
fn is_palindrome_table(input: Text, expected: Bool) {
    assert_eq(is_palindrome(&input), expected);
}
```

Tambahkan baris setiap kali bug muncul; `[6]` menjadi catatan historis.

## Snapshot melalui stdout {#snapshot-via-stdout}

Tangkap keluaran yang dirender dan bandingkan (diff) dengan berkas emas (golden file) yang disimpan di
dalam repositori. Berguna untuk kode apa pun yang kontraknya adalah *“hasilkan teks yang persis
seperti ini”* — pemformat kesalahan, codegen, pretty-printer, layar bantuan CLI:

```verum
mount core.io.file;

@test
fn renders_greeting_matches_golden() {
    let out = render_greeting(&"Alice");
    let golden = file.read_to_string(&"tests/fixtures/greeting.golden").unwrap();
    assert_eq(out, golden);
}
```

Perbarui berkas emas saat keluaran sengaja diubah:
`file.write(&"tests/fixtures/greeting.golden", &actual)`.

## Mengisolasi uji yang fluktuatif (flaky) {#locking-down-a-flake}

```verum
@test
@ignore("depends on network — manual run only")
fn fetches_real_data() { /* panggilan jaringan */ }
```

```bash
verum test                          # melewatinya
verum test --include-ignored        # menjalankannya secara manual
verum test --ignored                # hanya tumpukan uji flaky/yang dilewati
```

Jangan hapus uji yang fluktuatif — itu satu-satunya sinyal bahwa ada sesuatu yang
salah. Tandai terlebih dahulu, perbaiki nanti.

## Pemeriksaan regresi tolok ukur di CI {#bench-regression-check-in-ci}

```bash
# pra-perubahan: kunci angka saat ini (menulis target/bench/main.json)
verum bench --aot --save-baseline main

# pasca-perubahan: cetak tabel berdampingan dengan uji signifikansi
verum bench --aot --baseline main --noise-threshold 5.0

# JSON terbaca-mesin (verum-bench/v1) untuk gerbang CI terhadap target/bench/main.json
verum bench --aot --format json > current.json
jq -e --slurpfile base target/bench/main.json '
  ($base[0].results | map({(.name): .}) | add) as $b |
  [ .results[] | select($b[.name] != null)
    | . as $c | $b[.name] as $o
    | select((($c.median_ns - $o.median_ns) / $o.median_ns * 100) > 5.0
             and $c.ci95_lo_ns > $o.ci95_hi_ns)
  ] | length == 0
' current.json
```

Regresi = median bergeser lebih lambat melebihi ambang batas DAN interval kepercayaan 95 %
tidak saling tumpang tindih. Kedua kondisi harus terpenuhi.

## Lihat juga {#see-also}

- **[Panduan → Praktik terbaik pengujian](/id/docs/guides/testing-best-practices)** — aturan desain dan anti-pola.
- **[Tutorial → Panduan langkah demi langkah pengujian](/id/docs/tutorials/testing-walkthrough)** — perjalanan pengembang selengkapnya.
- **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)** — referensi generator dan penyusut (shrinker).
- **[Buku Resep → Predikat ramah refleksi](/id/docs/cookbook/logic-functions)** — pembuktian atas invarian vs PBT.

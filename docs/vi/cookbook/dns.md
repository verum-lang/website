---
title: "Tra cứu DNS"
description: "Phân giải tên miền — A, AAAA, MX, TXT, SRV, CNAME, PTR — với tra cứu bất đồng bộ và bộ phân giải tùy chỉnh."
locale: "vi"
canonicalId: "cookbook/dns"
canonicalSha256: "cbde6aa56a56f1e0"
slug: "/vi/docs/cookbook/dns"
---

# Tra cứu DNS {#dns-lookup}

Verum cung cấp một trình khách DNS thuần Verum (RFC 1035 qua UDP kèm dự phòng TCP)
mà phần triển khai giao thức của nó không yêu cầu `getaddrinfo` từ libc.
Đường dẫn socket của trình thông dịch phía máy chủ có thể sử dụng libc; tầng truyền tải
AOT được sinh ra phải tuân thủ [ranh giới mục tiêu nghiêm ngặt](/vi/docs/architecture/no-libc-architecture).
Các hàm tự do bất đồng bộ tham gia vào môi trường chạy bất đồng bộ, tuân thủ thời gian chờ
và tính đồng thời có cấu trúc.

## Bắt đầu nhanh {#quick-start}

Cấu hình một `Resolver` tùy chỉnh thuần Verum và kiểm tra một giá trị `DnsRecord`
định kiểu ở chế độ ngoại tuyến mà không cần phụ thuộc mạng bên ngoài:

```verum
mount core.net.addr.{Ipv4Addr};
mount core.net.dns.{DnsRecord, Resolver};

fn main() {
    let _resolver = Resolver.new()
        .nameserver(&"1.1.1.1")
        .timeout_ms(2500)
        .retries(2);

    let rec = DnsRecord.A(Ipv4Addr.new(127, 0, 0, 1));
    assert_eq(rec.record_type(), "A");
    assert_eq(rec.value_string(), "127.0.0.1");
    print(f"dns ok: {rec.record_type()} -> {rec.value_string()}");
}
```

## Phân giải thuận {#forward-resolution}

```verum
mount core.net.*;

async fn print_ips(host: &Text) {
    match lookup_host_async(host).await {
        Result.Ok(addrs) => {
            for a in &addrs { print(f"{host} -> {a}"); }
        }
        Result.Err(e) => eprint(f"dns: {e:?}"),
    }
}
```

Đầu ra:

```text
example.com -> 93.184.216.34
example.com -> 2606:2800:220:1:248:1893:25c8:1946
```

`lookup_host_async(host)` trả về cả bản ghi A lẫn AAAA dưới dạng `List<IpAddr>`.
Các hàm riêng cho từng họ địa chỉ là đồng bộ — không có `lookup_host_v4_async`
hay `lookup_host_v6_async`:

```verum
fn lookup_families(host: &Text) -> Result<(List<Ipv4Addr>, List<Ipv6Addr>), DnsError> {
    let v4 = lookup_host_v4(host)?;
    let v6 = lookup_host_v6(host)?;
    Result.Ok((v4, v6))
}
```

Bề mặt bất đồng bộ của `core.net.dns` gồm ba hàm tự do — `lookup_host_async`,
`lookup_addr_async` và `resolve_async`. Mọi hàm khác trong mô-đun, bao gồm mọi
phương thức của `Resolver`, đều là đồng bộ.

## Phân giải ngược (PTR) {#reverse-resolution-ptr}

```verum
mount core.net.{IpAddr, Ipv4Addr, lookup_addr_async};

async fn print_ptr() {
    let addr = IpAddr.V4(Ipv4Addr.new(1, 1, 1, 1));
    match lookup_addr_async(&addr).await {
        Result.Ok(name) => print(f"{addr} -> {name}"),
        Result.Err(e)   => eprint(f"dns: {e:?}"),
    }
}
// Đầu ra: 1.1.1.1 -> one.one.one.one
```

Tra cứu PTR bị giới hạn tốc độ bởi hầu hết các bộ phân giải công cộng. Hãy thử lại kèm
giãn cách (backoff) nếu bạn cần phân giải ngược hàng loạt — xem
[Khả năng phục hồi (Resilience)](/vi/docs/cookbook/resilience).

## Phân giải cho `connect()` {#resolve-for-connect}

```verum
mount core.net.{SocketAddr, TcpStream, resolve_async};

async fn connect_first() -> Result<TcpStream, Text> {
    let addrs: List<SocketAddr> = resolve_async(&"example.com", 443)
        .await
        .map_err(|e| f"{e}")?;

    TcpStream.connect_async(addrs[0])
        .await
        .map_err(|e| f"{e}")
}
```

`TcpStream.connect_async` tổng quát trên mọi đích `ToSocketAddrs`, nên trong đa số mã
nguồn bạn không cần gọi trực tiếp `resolve_async`:

```verum
mount core.net.TcpStream;

async fn connect_direct() -> Result<TcpStream, core.io.IoError> {
    // Phân giải DNS ngầm định + kết nối:
    TcpStream.connect_async("example.com:443").await
}
```

Ở tầng dưới, `ToSocketAddrs` phân giải tên máy chủ, thử lần lượt từng địa chỉ nhận được
và trả về socket kết nối thành công đầu tiên.

### Kết nối Happy-eyeballs {#happy-eyeballs-connect}

:::caution{title="Không khả dụng"}
Happy-eyeballs (RFC 8305 — chạy đua IPv4 và IPv6 với lợi thế khởi đầu cho IPv6)
chưa được triển khai. Cả `TcpStream.connect_happy_eyeballs_async` lẫn
`HappyEyeballsOptions` đều không tồn tại trong `core.net`.

`TcpStream.connect` và `TcpStream.connect_async` phân giải thông qua `ToSocketAddrs`
và thử tuần tự các địa chỉ trả về:

```verum
mount core.net.TcpStream;

async fn connect_examples() -> Result<(), core.io.IoError> {
    let _sync_stream = TcpStream.connect((&"example.com", 443))?;
    let _async_stream = TcpStream.connect_async((&"example.com", 443)).await?;
    Result.Ok(())
}
```

Vì phép duyệt là tuần tự, một địa chỉ không thể tới được sẽ tiêu tốn trọn vẹn thời gian
chờ kết nối trước khi địa chỉ tiếp theo được thử. Nếu bạn cần chạy đua địa chỉ song song,
hãy tự chạy đua các phép kết nối ứng viên bằng `select`.
:::

## Bộ phân giải tùy chỉnh {#custom-resolver}

Dùng `Resolver` khi bạn cần:

- Một tập máy chủ tên miền cụ thể.
- Thời gian chờ hoặc ngân sách thử lại khác mặc định.
- Các loại bản ghi ngoài A và AAAA.

```verum
mount core.net.{Ipv4Addr, Resolver};

fn build_resolver() -> Resolver {
    Resolver.new()
        .nameserver_ip(Ipv4Addr.new(1, 1, 1, 1))   // Cloudflare
        .nameserver_ip(Ipv4Addr.new(8, 8, 8, 8))   // Google
        .timeout_ms(3_000)
        .retries(2)
        .use_tcp(false)          // UDP trước, dự phòng TCP khi bị cắt cụt
        .search_domain("corp.internal")
        .ndots(1)
}
```

Các phương thức dựng trên `Resolver` gồm `new`, `system`, `nameserver`,
`nameserver_ip`, `timeout_ms`, `retries`, `search_domain`, `ndots`
và `use_tcp`. Xác thực DNSSEC và bộ nhớ đệm riêng cho từng bộ phân giải
không được tích hợp.

### Các loại bản ghi {#record-types}

Mọi phương thức truy vấn trên `Resolver` đều là **đồng bộ**. Không có hàm nào trong ba
hàm tự do bất đồng bộ (`lookup_host_async`, `lookup_addr_async`, `resolve_async`) nhận
`Resolver`. Hãy gọi trực tiếp các phương thức này hoặc đẩy chúng ra khỏi bộ thực thi bất đồng bộ
bằng `spawn_blocking`:

```verum
mount core.net.{DnsError, IpAddr, Resolver};

fn query_records(resolver: &Resolver, addr: &IpAddr) -> Result<(), DnsError> {
    // A + AAAA cùng lúc
    let _ips: List<IpAddr> = resolver.lookup(&"example.com")?;

    // MX — (độ ưu tiên, máy chủ trao đổi thư)
    let mxs: List<(Int, Text)> = resolver.lookup_mx(&"example.com")?;
    for (priority, exchange) in &mxs {
        print(f"{priority} {exchange}");
    }

    // TXT
    let _txts: List<Text> = resolver.lookup_txt(&"_dmarc.example.com")?;

    // SRV — tên dịch vụ lắp ghép đầy đủ; trả về (priority, weight, port, target)
    let _srv: List<(Int, Int, Int, Text)> = resolver.lookup_srv(&"_imap._tcp.example.com")?;

    // NS
    let _ns: List<Text> = resolver.lookup_ns(&"example.com")?;

    // PTR — tra cứu ngược
    let _name: Text = resolver.lookup_ptr(addr)?;
    Result.Ok(())
}
```

CNAME và SOA không có phương thức tiện ích riêng; hãy yêu cầu chúng thông qua
phương thức `query` tổng quát.

### Kiểu truy vấn tùy ý {#arbitrary-query-type}

```verum
mount core.net.{DnsError, DnsRecord, DnsRecordEntry, DnsRecordType, Resolver};

fn dump_records(resolver: &Resolver) -> Result<(), DnsError> {
    let entries: List<DnsRecordEntry> = resolver.query(&"example.com", DnsRecordType.A)?;

    for entry in &entries {
        print(f"ttl={entry.ttl}");
        match &entry.record {
            DnsRecord.A(addr)                    => print(f"A {addr}"),
            DnsRecord.AAAA(addr)                 => print(f"AAAA {addr}"),
            DnsRecord.CNAME(name)                => print(f"CNAME {name}"),
            DnsRecord.MX { priority, exchange }  => print(f"MX {priority} {exchange}"),
            DnsRecord.TXT(text)                  => print(f"TXT {text}"),
            DnsRecord.NS(host)                   => print(f"NS {host}"),
            DnsRecord.PTR(name)                  => print(f"PTR {name}"),
            DnsRecord.SRV { priority, weight, port, target } => {
                print(f"SRV {priority} {weight} {target}:{port}");
            }
            DnsRecord.SOA { mname, serial, .. }  => print(f"SOA {mname} {serial}"),
        }
    }
    Result.Ok(())
}
```

`DnsRecordType` có mười biến thể: `A`, `AAAA`, `CNAME`, `MX`, `TXT`,
`NS`, `PTR`, `SRV`, `SOA` và `ANY`. Mỗi `DnsRecordEntry` ghép một
`record: DnsRecord` với `ttl: Int` tính bằng giây.

## Lưu bộ nhớ đệm {#caching}

:::caution{title="Không có bộ nhớ đệm DNS tích hợp"}
`core.net.dns` không duy trì bộ nhớ đệm phản hồi nội bộ. Mọi lời gọi tới
`lookup`, `query`, hoặc các hàm tra cứu tự do đều truy vấn trực tiếp máy chủ tên miền.

Nếu ứng dụng của bạn cần lưu đệm DNS, hãy tự lưu kết quả vào bộ nhớ đệm riêng
(ví dụ: lập chỉ mục theo `(hostname, DnsRecordType)` và cho hết hạn dựa trên trường
`ttl` trả về trên từng `DnsRecordEntry`).
:::

## DNS-over-HTTPS (DoH) {#dns-over-https-doh}

:::caution{title="Không khả dụng"}
`core.net.dns` không bao gồm tầng truyền tải DNS-over-HTTPS (DoH).
`Resolver` giao tiếp qua UDP thuần với dự phòng TCP (hoặc TCP trực tiếp
qua `.use_tcp(true)`). Nếu bạn cần DoH, hãy mã hóa thông điệp dạng đường truyền (wire message)
và gửi yêu cầu HTTPS bằng [`Http1Client`](/vi/docs/cookbook/http-client) tới điểm cuối DoH
mà bạn chọn.
:::

## Hàm hỗ trợ kiểm tra hợp lệ {#validation-helpers}

`core.net.dns` xuất ra `is_ip_address(&Text) -> Bool` và `is_valid_domain(&Text) -> Bool`
để bạn tránh phát truy vấn DNS cho các literal IP hoặc tên máy chủ sai định dạng:

```verum
mount core.net.{
    DnsError, IpAddr, Ipv4Addr, Ipv6Addr,
    is_ip_address, is_valid_domain, lookup_host_async,
};

fn parse_ip_literal(input: &Text) -> Maybe<IpAddr> {
    if let Result.Ok(v4) = Ipv4Addr.parse(input) {
        return Maybe.Some(IpAddr.V4(v4));
    }
    if let Result.Ok(v6) = Ipv6Addr.parse(input) {
        return Maybe.Some(IpAddr.V6(v6));
    }
    Maybe.None
}

fn should_resolve(input: &Text) -> Bool {
    !is_ip_address(input) && is_valid_domain(input) && input.len() <= 253
}

async fn resolve_or_parse(host: &Text) -> Result<List<IpAddr>, DnsError> {
    if should_resolve(host) {
        lookup_host_async(host).await
    } else if let Maybe.Some(ip) = parse_ip_literal(host) {
        Result.Ok([ip])
    } else {
        Result.Err(DnsError.InvalidName)
    }
}
```

## Phân giải hàng loạt kèm áp lực ngược {#bulk-resolution-with-backpressure}

Để phân giải đồng thời nhiều tên máy chủ mà không làm quá tải máy chủ tên miền,
hãy giới hạn mức độ song song bằng `core.async.semaphore.AsyncSemaphore` bên trong một
`nursery` và bảo vệ ánh xạ đầu ra dùng chung bằng `Mutex`:

```verum
mount core.async.semaphore.AsyncSemaphore;
mount core.net.{IpAddr, lookup_host_async};
mount core.sync.Mutex;

async fn resolve_many(hosts: &List<Text>, concurrency: Int) -> Map<Text, List<IpAddr>> {
    let sem = Shared.new(AsyncSemaphore.new(concurrency));
    let out: Shared<Mutex<Map<Text, List<IpAddr>>>> = Shared.new(Mutex.new(Map.new()));

    nursery(on_error: wait_all) {
        for host in hosts {
            let sem_ref = sem.clone();
            let out_ref = out.clone();
            let host_owned = host.clone();
            spawn {
                if let Result.Ok(_permit) = sem_ref.acquire().await {
                    let ips = match lookup_host_async(&host_owned).await {
                        Result.Ok(found) => found,
                        Result.Err(_) => List.new(),
                    };
                    let mut guard = out_ref.lock().unwrap();
                    guard.insert(host_owned, ips);
                }
            };
        }
    }

    let guard = out.lock().unwrap();
    guard.clone()
}
```

## Lỗi DNS {#dns-errors}

`core.net.dns.DnsError` định nghĩa 13 biến thể:

| Biến thể `DnsError` | Ý nghĩa |
|---|---|
| `NotFound` | Tên miền không tồn tại (`NXDOMAIN`). |
| `HostNotFound` | Không tìm thấy máy chủ. |
| `TryAgain` | Lỗi tra cứu tạm thời; an toàn để thử lại. |
| `NoRecovery` | Lỗi bộ phân giải không thể khôi phục. |
| `NoData` | Tên miền hợp lệ, nhưng không có bản ghi nào thuộc loại được yêu cầu. |
| `Timeout` | Không nhận được phản hồi trong thời gian chờ đã cấu hình. |
| `ServerError` | Lỗi máy chủ tên miền (`SERVFAIL` / `NOTIMP`). |
| `InvalidName` | Tên miền không hợp lệ về mặt cú pháp. |
| `InvalidResponse` | Phản hồi DNS sai định dạng (`FORMERR` hoặc giải mã thất bại). |
| `NetworkError(Text)` | Lỗi socket hoặc mạng ở tầng dưới. |
| `Truncated` | Phản hồi UDP bị cắt cụt (cờ `TC`) và yêu cầu dùng TCP. |
| `Refused` | Máy chủ tên miền từ chối truy vấn (`REFUSED`). |
| `Other(Text)` | Bất kỳ lỗi DNS nào khác kèm thông báo mô tả. |

## Kiểm thử {#testing}

:::caution{title="Không có ngữ cảnh giả lập tích hợp"}
`core.net.dns` không cung cấp `MockResolver`, và `Resolver` là một giá trị
thông thường chứ không phải một `context` tiêm phụ thuộc.
:::

Hãy trỏ một `Resolver` tới một máy chủ tên miền giả lập trên loopback để kiểm thử ngoại tuyến:

```verum
mount core.net.{Ipv4Addr, Resolver};

fn test_loopback_resolver() {
    let resolver = Resolver.new()
        .nameserver_ip(Ipv4Addr.new(127, 0, 0, 1))
        .timeout_ms(200)
        .retries(0)
        .use_tcp(false);

    match resolver.lookup(&"example.com") {
        Result.Ok(ips) => assert(ips.len() > 0),
        // Đối với một cổng loopback chưa gắn kết, hệ điều hành có thể trả về lỗi mạng
        // thay vì `Timeout`; hãy xử lý biến thể lỗi thực tế.
        Result.Err(err) => print(f"lookup failed: {err}"),
    }
}
```

Các hàm tự do (`lookup_host`, `lookup_addr`, `resolve` và các bản sao `_async` của chúng)
đọc cấu hình bộ phân giải hệ thống và không thể chuyển hướng sang máy chủ tên miền giả lập;
hãy dùng một `Resolver` đã cấu hình khi các bài kiểm thử cần tách khỏi mạng công cộng.

## Xem thêm {#see-also}

- **[`stdlib/net`](/vi/docs/stdlib/net)** — API bộ phân giải và các kiểu bản ghi đầy đủ.
- **[Máy chủ echo TCP](/vi/docs/cookbook/tcp)** — sử dụng phân giải `ToSocketAddrs`.
- **[Trình khách HTTP](/vi/docs/cookbook/http-client)** — sử dụng phân giải DNS ở tầng dưới.
- **[Khả năng phục hồi (Resilience)](/vi/docs/cookbook/resilience)** — các mẫu thử lại và
  bộ ngắt mạch xoay quanh lời gọi mạng.

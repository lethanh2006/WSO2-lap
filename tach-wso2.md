# Tách WSO2 thành 3 phần: Control Plane, Traffic Manager, Gateway

Trước đây cả WSO2 nằm trong **1 container `apim`** (vai trò "all-in-one"), dữ liệu lưu ở H2 nằm ngay trong container đó.
Bây giờ tách thành **3 container WSO2** + **1 Postgres dùng chung**:

| Container | Là gì | Ví như | Cổng mở ra máy bạn |
|---|---|---|---|
| `cp` | Control Plane: Publisher, DevPortal, Admin, Key Manager | phòng quản lý | `9443` |
| `gw` | Gateway: mọi request gọi API đi qua đây | cổng bảo vệ | `8243` |
| `tm` | Traffic Manager: đếm lượt gọi, quyết định chặn | người đếm lượt | không mở |
| `db` | Postgres: `apim_db`, `shared_db` | cuốn sổ chung | không mở |
| `todo` | Backend thật (server.js) | | `3000` (cửa sau, chỉ để so sánh) |

Tài liệu gồm 4 phần: **1. Các file** → **2. Luồng** → **3. Cổng** → **4. Lệnh hay dùng**.

---

## 1. Các file: làm gì, lấy ở đâu, tác dụng gì

```
wso2-lap/
├── compose.yaml                              dựng 5 container
├── .env                                      khoá mã hoá (KHÔNG commit)
├── .gitignore                                bỏ qua .env
├── tach-wso2.md                              tài liệu này
├── dang-ky.md                                đăng ký / đăng nhập: từng màn hình, có ảnh, có dữ liệu DB
├── tao-va-goi-api.md                         tạo API → key → gọi → bị chặn → thu hồi: từng màn hình
├── anh/dang-ky/, anh/api/                    ảnh chụp cho 2 file trên
├── todo/
│   ├── Dockerfile                            (có từ trước)
│   └── server.js                             (có từ trước) backend thật
├── db/
│   ├── init.sh                               tạo 2 database rồi chạy 2 file .sql
│   ├── apim_db.sql                           bảng của API Manager
│   └── shared_db.sql                         bảng user, role, registry
└── wso2/
    ├── Dockerfile                            image WSO2 + driver Postgres
    ├── cp/repository/conf/deployment.toml    cấu hình Control Plane
    ├── tm/repository/conf/deployment.toml    cấu hình Traffic Manager
    └── gw/repository/conf/deployment.toml    cấu hình Gateway
```

### `compose.yaml`

- **Tác dụng:** khai báo 5 container, cổng nào mở ra máy, container nào phải chờ container nào.
- **Lấy ở đâu:** tự viết.
- **Nội dung chính:**

| Service | Image | Chờ | Ghi chú |
|---|---|---|---|
| `todo` | build từ `todo/` | | |
| `db` | `postgres:16-alpine` (image chính thức trên Docker Hub) | | volume `pgdata` giữ dữ liệu |
| `cp` | `wso2/wso2am-acp:4.7.0` + driver | `db` healthy | |
| `tm` | `wso2/wso2am-tm:4.7.0` + driver | `cp` healthy | |
| `gw` | `wso2/wso2am-universal-gw:4.7.0` + driver | `cp` healthy, `tm`, `todo` | |

  - 3 image `wso2am-acp`, `wso2am-tm`, `wso2am-universal-gw` là image chính thức WSO2 đưa lên Docker Hub, mỗi image chỉ chứa 1 phần. (Image cũ `wso2/wso2am` chứa cả 3.)
  - **Healthcheck** để biết container đã chạy xong chưa:
    - `db`: `pg_isready -h 127.0.0.1`. Lúc `init.sh` đang chạy, Postgres chưa mở TCP, nên chỉ "healthy" khi đã tạo xong bảng.
    - `cp`: gọi `https://localhost:9443/services/Version` trong chính container.
    - `gw`: gọi `https://localhost:9443/api/am/gateway/v2/server-startup-healthcheck`.
  - **Cách đưa cấu hình vào WSO2:** mount `./wso2/cp` vào `/home/wso2carbon/wso2-config-volume`.
    Script khởi động có sẵn trong image (`/home/wso2carbon/docker-entrypoint.sh`) sẽ chép thư mục này **đè lên** thư mục cài đặt WSO2 trước khi chạy.
    Vì vậy chỉ cần dựng đúng cây `repository/conf/deployment.toml`.
  - **Biến `WSO2_ENCRYPTION_KEY`** đọc từ `.env`, truyền vào cả `cp`, `tm`, `gw`.

### `.env`

- **Tác dụng:** chứa `WSO2_ENCRYPTION_KEY`, khoá mã hoá dữ liệu nhạy cảm WSO2 lưu trong DB.
- **Lấy ở đâu:** tạo bằng lệnh `openssl rand -hex 32` (64 ký tự hex). **Không commit** (đã ghi trong `.gitignore`).
- **Vì sao cần:**
  - Nếu `deployment.toml` không có mục `[encryption]`, mỗi lần container khởi động, WSO2 **tự sinh một khoá ngẫu nhiên** (log báo `A random encryption key has been created`).
  - 3 node dùng chung 1 DB mà mỗi node một khoá thì dữ liệu node này mã hoá, node kia không đọc được.
  - Tạo lại container là ra khoá mới, nên dữ liệu cũ trong Postgres không giải mã được nữa.
  - Vì vậy cả 3 file `deployment.toml` đều ghi `key = "$env{WSO2_ENCRYPTION_KEY}"`, cùng đọc một khoá.
- **Mất file này** thì phải xoá DB làm lại (`docker compose down -v`). Muốn tạo lại:
  `echo "WSO2_ENCRYPTION_KEY=$(openssl rand -hex 32)" > .env`

### `db/apim_db.sql`, `db/shared_db.sql`

- **Lấy ở đâu:** **chép nguyên**, không sửa chữ nào, từ bộ cài WSO2 4.7.0 có sẵn trong image:

| File | Bản gốc trong image `wso2/wso2am:4.7.0` |
|---|---|
| `db/apim_db.sql` | `/home/wso2carbon/wso2am-4.7.0/dbscripts/apimgt/postgresql.sql` |
| `db/shared_db.sql` | `/home/wso2carbon/wso2am-4.7.0/dbscripts/postgresql.sql` |

  Kiểm tra lại được (không in gì nghĩa là giống hệt):
  ```bash
  docker run --rm --entrypoint cat wso2/wso2am:4.7.0 /home/wso2carbon/wso2am-4.7.0/dbscripts/apimgt/postgresql.sql | diff - db/apim_db.sql
  ```
- **Tác dụng:** tạo bảng. Bảng nào nằm ở DB nào:

| Database | Số bảng | Bảng tiêu biểu | Chứa gì |
|---|---|---|---|
| `apim_db` | 247 | `AM_API`, `AM_APPLICATION`, `AM_SUBSCRIPTION` | API, app, subscription |
| | | `AM_GW_API_ARTIFACTS` | bản API đã deploy, để gateway tải về |
| | | `AM_KEY_MANAGER`, `IDN_OAUTH_CONSUMER_APPS` | key manager, key/secret của app |
| | | `AM_REVOKED_JWT` | token đã bị thu hồi |
| `shared_db` | 51 | `UM_USER`, `UM_ROLE`, `UM_USER_ROLE` | user, role |
| | | `REG_*` | registry (WSO2 lưu file định nghĩa API ở đây) |

- **Ai dùng DB nào** (theo cấu hình trong `wso2/*/deployment.toml`):
  `cp` dùng cả `apim_db` + `shared_db`. `tm` và `gw` chỉ dùng `shared_db` (để đọc user, role).
  `gw` **không** đọc `apim_db`: API, subscription đều được `cp` gửi sang (xem phần Luồng).

### `db/init.sh`

- **Lấy ở đâu:** tự viết.
- **Tác dụng:** tạo 2 database trống `apim_db`, `shared_db`, rồi chạy 2 file `.sql` ở trên vào đúng DB.
- **Chạy lúc nào:** image Postgres chính thức tự chạy mọi file trong `/docker-entrypoint-initdb.d/`, **chỉ một lần**, khi volume dữ liệu còn trống.
  Muốn chạy lại thì phải xoá volume: `docker compose down -v`.
- Tên `apim_db`, `shared_db` lấy theo tên mục `[database.apim_db]`, `[database.shared_db]` trong `deployment.toml`.

### `wso2/Dockerfile`

- **Lấy ở đâu:** tự viết.
- **Tác dụng:** image WSO2 gốc **không có** driver JDBC cho Postgres (trong `repository/components/lib/` chỉ có vài file `.jar` khác).
  Dockerfile thêm `postgresql-42.7.15.jar` tải từ Maven Central (kho thư viện Java chính thức).
  - `--checksum=sha256:...`: tải về mà mã băm sai (file bị sửa) thì build dừng.
  - Dùng chung cho cả 3 phần: `compose.yaml` truyền `BASE_IMAGE` khác nhau (`acp`, `tm`, `universal-gw`).

### `wso2/cp|tm|gw/repository/conf/deployment.toml`

- **Tác dụng:** file cấu hình chính của WSO2. Mỗi phần một file.
- **Lấy ở đâu:** sửa từ 3 nguồn:
  1. `deployment.toml` mặc định có sẵn trong từng image (`wso2am-acp`, `wso2am-tm`, `wso2am-universal-gw`);
  2. các file mẫu trong bộ cài all-in-one: `repository/resources/conf/deployment-templates/` (`control-plane.toml`, `gateway-worker.toml`, `traffic-manager.toml`);
  3. tài liệu WSO2 4.7, trang "Pattern 3 - Distributed Setup".
- `server_role = "default"`: trong image riêng, "default" chính là vai trò của image đó (image `acp` thì là control plane...).
- `hostname = "localhost"` ở cả 3: để link WSO2 sinh ra (trang đăng nhập, địa chỉ gọi API trên DevPortal) mở được từ trình duyệt máy bạn.
  Còn giữa các container với nhau thì gọi bằng tên service: `cp`, `tm`, `gw`, `db`.
- **Đã sửa gì so với mặc định:**

| Mục | `cp` | `tm` | `gw` |
|---|---|---|---|
| `[database.*]` | `apim_db`, `shared_db` → Postgres `db` | `shared_db` → Postgres | `shared_db` → Postgres |
| `[[apim.gateway.environment]]` | gateway `Default` ở `https://gw:9443/services/`; địa chỉ hiện cho người dùng: `https://localhost:8243` | | |
| `[apim.event_hub]` | chính nó là event hub: `tcp://localhost:5672` | nghe `tcp://cp:5672` | nghe `tcp://cp:5672` |
| `[apim.key_manager]` | (Key Manager nằm trong cp) | | `https://cp:9443/services/` |
| `[apim.throttling]` | | | nhận quyết định chặn từ `tcp://tm:5672`, gửi số liệu tới `tcp://tm:9611` / `ssl://tm:9711` |
| `[apim.sync_runtime_artifacts.gateway]` | | | chỉ nhận API deploy lên nhãn `Default` |
| `[oauth.endpoints]` | `oauth2_jwks_url = "https://cp:9443/oauth2/jwks"` (xem bên dưới) | | |
| `[encryption]` | `$env{WSO2_ENCRYPTION_KEY}` | như cp | như cp |

- **Vì sao phải sửa `oauth2_jwks_url`** (lỗi gặp thật khi dựng):
  - JWKS là địa chỉ `cp` công bố **khoá công khai**, để `gw` kiểm tra chữ ký token. `cp` gửi địa chỉ này cho `gw`.
  - Mặc định địa chỉ là `https://localhost:9443/oauth2/jwks`. Nhưng "localhost" khi đứng trong container `gw` lại chính là `gw`: hỏi vào đó được **404**.
  - Hậu quả: `gw` log `Invalid JWKS endpoint`, mọi request có token đều bị **500** `Unclassified Authentication Failure`.
  - Đổi sang `https://cp:9443/oauth2/jwks` (từ `gw` hỏi được **200**) thì chạy. Trình duyệt không dùng địa chỉ này, nên không ảnh hưởng gì.

---

## 2. Luồng

### Sơ đồ tổng

```
 máy bạn                         mạng Docker
 ─────────                       ───────────────────────────────────────────────────────
 trình duyệt ── :9443 ─────────▶ cp ── event hub :5672 ──┬──────────────▶ tm
 (Publisher, DevPortal,           │ Publisher            │ (gói giới hạn) │ đếm lượt
  đăng ký, lấy token)             │ DevPortal            │                │
                                  │ Admin                ▼                │
                                  │ Key Manager          gw ◀── :5672 ────┘ quyết định chặn
 curl ───────── :8243 ───────────────────────────────▶   gw ── :9611 ───▶ tm  số liệu lượt gọi
                                  │                       │
                                  ▼                       ▼
                                  db (Postgres)          todo:3000
```

Có 2 loại đường đi:
- **Đường quản lý** (bạn bấm trên web): `trình duyệt → cp → db`, rồi `cp` **báo** cho `gw`, `tm` qua event hub.
- **Đường gọi API** (mỗi request): `curl → gw → todo`. `gw` không hỏi `db` mà dùng những gì `cp` đã báo trước.

### Luồng 0: Khởi động (`docker compose up -d`)

```
db ─▶ (lần đầu) init.sh tạo 2 DB + bảng ─▶ healthy
        │
        ▼
cp ─▶ tạo admin, Key Manager mặc định, các gói giới hạn mặc định (nếu DB còn trống)
      mở event hub :5672 ─▶ healthy
        │
        ├────────▶ tm ─▶ nối vào cp:5672, tải các gói giới hạn, mở :9611 / :5672 cho gw
        │
        └────────▶ gw ─▶ nối vào cp:5672 và tm:5672
                         tải từ cp: các API đã deploy, app, subscription, key manager
                         sẵn sàng nhận request ở :8243
```

### Luồng 1: Đăng ký tài khoản (Sign up trên DevPortal)

> Chi tiết từng màn hình, có ảnh chụp và dữ liệu thật trong DB: **[dang-ky.md](dang-ky.md)**.

```
trình duyệt ─▶ cp: /accountrecoveryendpoint/register.do
                │ kiểm tra: username 3–30 ký tự, mật khẩu 5–30 ký tự, không có dấu cách
                ▼
               shared_db: UM_USER            (user mới, mật khẩu đã băm + salt)
                          UM_USER_ATTRIBUTE  (họ tên, email... gọi là "claim")
                          UM_HYBRID_USER_ROLE (role Internal/subscriber, Internal/selfsignup)
```

- Không gửi email xác nhận, không khoá tài khoản: dùng được ngay.
- Role `Internal/subscriber` (cấu hình mặc định trong `tenant-conf.json` của bộ cài): **chỉ vào được DevPortal**, không vào được Publisher, Admin.
- Không gõ `@` trong username: WSO2 hiểu phần sau `@` là tenant (một "công ty" khác trên cùng server).

### Luồng 2: Đăng nhập Publisher / DevPortal

```
trình duyệt ─▶ cp: /devportal ─(chưa đăng nhập)─▶ chuyển sang cp: /authenticationendpoint/login.do
                                                    │ so mật khẩu với UM_USER (shared_db)
                                                    ▼
              cp: /devportal ◀── trả về kèm "code" ──┘
              DevPortal đổi code lấy token, dùng token đó gọi REST API của cp
```

- Trang đăng nhập **thuộc Key Manager**, không thuộc DevPortal, giống nút "Đăng nhập bằng Google". Đây là luồng OAuth2 *authorization code*.
- Code lưu ở `apim_db.IDN_OAUTH2_AUTHORIZATION_CODE` (dùng 1 lần), token ở `apim_db.IDN_OAUTH2_ACCESS_TOKEN`.
- Đã đăng nhập DevPortal rồi mở Publisher thì không phải gõ lại mật khẩu (SSO). Nhưng user `subscriber` chỉ được cấp quyền `openid` cho Publisher, nên bị 403.
- Cả bước này chỉ có `cp` và `db`. `gw`, `tm` không tham gia.

> **Luồng 3 → 8 làm thật từng màn hình, có ảnh chụp và dữ liệu DB, log:** [tao-va-goi-api.md](tao-va-goi-api.md).

### Luồng 3: Tạo API → Deploy → Publish (Publisher)

```
① Tạo API (TodoAPI, /todo, endpoint http://todo:3000)
   cp ─▶ apim_db: AM_API          + registry trong shared_db

② Deploy (Deployments → Deploy lên Default)
   cp ─▶ apim_db: AM_GW_API_ARTIFACTS  (bản API đóng gói sẵn cho gateway)
   cp ── event hub :5672: "có API mới deploy lên Default" ──▶ gw
   gw ── gọi sang cp, tải bản API về ──▶ từ giờ gw biết /todo/1.0.0 → http://todo:3000

③ Publish (Lifecycle → Publish)
   cp ─▶ apim_db: trạng thái API = PUBLISHED ─▶ TodoAPI hiện trên DevPortal
```

- **Deploy** = đưa API lên cổng (`gw`). **Publish** = cho API hiện trên "cửa hàng" (DevPortal). Hai việc khác nhau.
- Chỉ Deploy, không Publish: gọi được nhưng người ngoài không thấy để đăng ký dùng.

### Luồng 4: Tạo app → Subscribe → Lấy key (DevPortal)

```
① Tạo app (TodoApp)                 cp ─▶ apim_db: AM_APPLICATION
② Subscribe TodoAPI, gói Unlimited  cp ─▶ apim_db: AM_SUBSCRIPTION
③ Generate Keys                     Key Manager (trong cp) tạo consumer key + secret
                                    ─▶ apim_db: IDN_OAUTH_CONSUMER_APPS

   Secret chỉ hiện MỘT lần lúc tạo. Một app có thể có nhiều secret, mỗi cái có hạn riêng.
   Lưu ý: mặc định secret lưu NGUYÊN VĂN trong apim_db.IDN_OAUTH_CONSUMER_SECRETS (đã kiểm tra).

   Sau mỗi bước, cp ── event hub ──▶ gw: "app mới / subscription mới / key mới"
   gw giữ danh sách này trong bộ nhớ, để lúc gọi API khỏi phải hỏi DB
```

### Luồng 5: Lấy token

```
curl ── POST https://localhost:9443/oauth2/token ──▶ cp (Key Manager)
        grant_type=client_credentials
        + consumer key:secret
                                                    │ kiểm tra key/secret
                                                    │ ký token JWT bằng khoá riêng của cp
curl ◀──────────── access_token (JWT, hạn 1 giờ) ───┘
```

- Token JWT là một chuỗi có chữ ký, ghi sẵn bên trong: ai cấp (`iss = https://localhost:9443/oauth2/token`), cho app nào, hết hạn lúc nào.
- Vì có chữ ký, `gw` **tự kiểm tra được**: chỉ cần khoá công khai của `cp`, lấy ở `https://cp:9443/oauth2/jwks`. Không phải đưa token sang `cp` hỏi mỗi lần.
- Trên cổng `8243` **không có** `/token` (image all-in-one cũng không có). Luôn lấy token ở `https://localhost:9443/oauth2/token`.

### Luồng 6: Gọi API (mỗi request)

```
curl ── GET https://localhost:8243/todo/1.0.0/todos ──▶ gw
        Authorization: Bearer <token>
                                                         │ ① có token không?                    không → 401
                                                         │ ② chữ ký đúng, còn hạn, chưa bị thu hồi? sai → 401
                                                         │ ③ app này đã subscribe API này chưa?   chưa → 403
                                                         │ ④ tm có đang bảo chặn không?           có   → 429
                                                         │ ⑤ bỏ header Authorization, chuyển tiếp
                                                         ▼
                                                       todo:3000/todos ── trả dữ liệu ──▶ gw ──▶ curl
                                                         │
                                         gw ── "vừa có 1 lượt" ── :9611 ──▶ tm
```

- `remove_outbound_auth_header = true` (trong `gw/deployment.toml`): token **không** bị chuyển xuống `todo`.
  Log `todo` khi gọi qua `gw`: `GET /todos | header: activityid, accept-encoding, host, connection, user-agent`.
  Không có `authorization`. `activityid` là mã theo dõi request do `gw` gắn thêm.
- Toàn bộ bước ①–④ chạy trong `gw`, không ai hỏi `db`.
- Kết quả kiểm tra thật:

| Gọi | Kết quả |
|---|---|
| không có token | `401` `{"code":"900902","message":"Missing Credentials"}` |
| token bị sửa 1 ký tự | `401` `{"code":"900901","message":"Invalid Credentials"}` |
| token đúng | `200` `[]` (dữ liệu từ `todo`) |

### Luồng 7: Đếm lượt và chặn (Traffic Manager)

```
gw ── mỗi lượt gọi: app nào, API nào, gói nào ── :9611 ──▶ tm
                                                          │ đếm theo gói (vd 5 lượt/phút)
                                                          │ vượt?
gw ◀── "chặn app X với API Y đến hh:mm" ── :5672 (của tm) ─┘
gw: request tiếp theo của app X ─▶ 429 Too Many Requests (không tới todo)
```

- Có 2 lớp giới hạn: **gói của app** (đặt lúc tạo app, mặc định `10PerMin`) và **gói của subscription** (mặc định `Unlimited`). Lớp nào chạm trần trước thì bị chặn.
- Đã thử thật với TodoApp (`10PerMin`): 11 lần đầu được 200, từ lần 12 bị `429` `900803 Message throttled out`, sang phút mới gọi lại được.
  Lọt 11 lần chứ không phải 10, vì quyết định chặn từ `tm` tới `gw` chậm một nhịp.

### Luồng 8: Thu hồi token

```
curl ── POST https://localhost:9443/oauth2/revoke (token) ──▶ cp
cp ─▶ apim_db: AM_REVOKED_JWT
cp ── event hub :5672: "token này bị thu hồi" ──▶ gw ghi nhớ
gw: request mang token đó ─▶ 401, dù token chưa hết hạn
```

- Đã thử thật: thu hồi lúc `03:42:10.04`, 1 giây sau vẫn gọi được, từ khoảng **1,5 giây** sau thì bị `401` `Invalid JWT token`.
  Đó là thời gian tin báo đi từ `cp` qua event hub sang `gw`.

---

## 3. Cổng

| Cổng | Của | Ai gọi vào | Dùng để |
|---|---|---|---|
| `9443` | cp | trình duyệt, curl (qua `127.0.0.1:9443`); `gw`, `tm` | web, REST API, lấy token, các dịch vụ nội bộ |
| `5672` | cp | `gw`, `tm` | event hub: báo API mới, app, subscription, token bị thu hồi... |
| `8243` | gw | curl (qua `127.0.0.1:8243`) | gọi API (HTTPS) |
| `9443` | gw | healthcheck | cổng quản lý riêng của gw |
| `9611` / `9711` | tm | `gw` | số liệu từng lượt gọi (9711 là kênh SSL để xác thực) |
| `5672` | tm | `gw` | quyết định chặn |
| `5432` | db | `cp`, `tm`, `gw` | Postgres |
| `3000` | todo | `gw`; máy bạn (cửa sau) | backend |

Chỉ có `9443` (cp), `8243` (gw) và `3000` (todo) được mở ra máy bạn, và chỉ ở `127.0.0.1`.

---

## 4. Lệnh hay dùng

```bash
docker compose up -d --build        # dựng / cập nhật (lần đầu mất ~3 phút để cp, tm, gw khởi động)
docker compose ps                   # xem trạng thái; cp, gw phải là (healthy)
docker compose logs -f gw           # xem log gateway (đổi gw thành cp, tm, db, todo)
docker compose restart gw           # sửa wso2/gw/... xong thì restart để nạp lại cấu hình
docker compose down                 # xoá container, GIỮ dữ liệu (volume pgdata)
docker compose down -v              # xoá luôn dữ liệu, lần sau init.sh chạy lại từ đầu
```

**Container `apim` cũ** (all-in-one, dữ liệu H2 cũ) vẫn còn, chỉ đang dừng. Muốn quay lại xem:

```bash
docker compose stop cp tm gw        # nhả cổng 9443, 8243
docker start wso2-lap-apim-1
```

`docker compose up` sẽ cảnh báo "orphan container" vì `apim` không còn trong `compose.yaml`. Đó chỉ là cảnh báo.
Đừng thêm `--remove-orphans` nếu còn muốn giữ nó.

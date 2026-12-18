# Tạo API → lấy key → gọi API → bị chặn → thu hồi token, từng màn hình

Tài liệu này đi qua **Luồng 3 → 8** trong [tach-wso2.md](tach-wso2.md). Mỗi bước trả lời 3 câu:
**bạn làm gì** → **phía sau chạy những gì** → **dữ liệu ghi vào đâu**.

- Ảnh chụp tự động (trình duyệt chạy ẩn), số liệu lấy từ DB và log thật, ngày 18/12/2026, trên stack tách 3 phần.
- **Hai vai, hai người:**
  - `admin` là **người làm API**: dùng Publisher (Phần A).
  - `dev1` là **người dùng API**: dùng DevPortal (Phần B), rồi gọi API bằng `curl` (Phần C). Tài khoản này tạo ở [dang-ky.md](dang-ky.md).
- Mọi secret, key, token trong ảnh và trong tài liệu **đã được che**.

Những gì tạo ra ở đây **vẫn còn** để bạn dùng tiếp: **TodoAPI** (đã deploy + publish) và **TodoApp** của `dev1` (đã subscribe, đã có key).
Token dùng trong tài liệu đã bị thu hồi ở Phần C4. Secret của TodoApp chỉ hiện một lần và đã bị che, nên muốn tự gọi thì vào DevPortal tạo secret mới (xem [B6](#b6-secret-chỉ-hiện-một-lần)).

---

## Ai tham gia

```
Phần A (admin, Publisher)      trình duyệt ─▶ cp ─▶ db
                                              cp ── event hub ──▶ gw   (lúc Deploy)
                                              cp ◀── "đã xong" ─── gw

Phần B (dev1, DevPortal)       trình duyệt ─▶ cp ─▶ db
                                              cp ── event hub ──▶ gw   (app, subscription, key mới)

Phần C (dev1, curl)            curl ─▶ cp  (lấy token, thu hồi token)
                               curl ─▶ gw ─▶ todo
                                       gw ◀──▶ tm  (đếm lượt, quyết định chặn)
```

---

# Phần A. Người làm API: `admin` trên Publisher

## A1. Trang chủ Publisher

**Bạn làm:** mở `https://localhost:9443/publisher`, đăng nhập `admin` / `admin`.
Trang đăng nhập và luồng OAuth2 giống hệt DevPortal, xem [dang-ky.md](dang-ky.md).

![Trang chủ Publisher](anh/api/01-publisher-trang-chu.png)

Bấm **REST API → Start From Scratch**: tạo API REST từ đầu, không nhập file OpenAPI có sẵn.

---

## A2. Điền form tạo API

![Form tạo API](anh/api/02-tao-api-form.png)

| Ô | Điền | Nghĩa |
|---|---|---|
| Name | `TodoAPI` | tên hiển thị trên Publisher, DevPortal |
| Context | `/todo` | **đường dẫn trên gateway**. Gateway ghép thêm version: `https://localhost:8243/todo/1.0.0/...` (dòng chữ nhỏ dưới ô ghi *API will be exposed in /todo/1.0.0 context at the gateway*) |
| Version | `1.0.0` | phiên bản. Sau này có `2.0.0` thì 2 bản chạy song song, khác đường dẫn |
| Endpoint | `http://todo:3000` | **backend thật**. Ghi tên container `todo`, vì người gọi tới đây là `gw`, đứng trong mạng Docker |

**Bấm Create.** Phía sau: `cp` ghi API vào DB. `gw` **chưa biết gì** về API này.

```
apim_db.AM_API
 api_id | api_uuid                             | api_name | context     | api_version | status  | api_provider
      4 | 89006f27-5800-4365-a439-f3578f03675f | TodoAPI  | /todo/1.0.0 | 1.0.0       | CREATED | admin
```

---

## A3. Trang Overview của API

![Overview TodoAPI](anh/api/03-api-vua-tao-overview.png)

- Thanh tiến độ trên cùng cho biết còn thiếu gì: **Develop** (xong) → **Deploy** → **Test** → **Business Plan**.
- Trạng thái góc trên: **CREATED**.
- **Security: OAuth2**: gọi API này phải có token.
- **Business Plans: Unlimited**: gói mặc định khi người dùng subscribe (xem [B3](#b3-subscribe-todoapi)).

---

## A4. Resources: những đường dẫn được phép đi qua

**Bạn làm:** menu trái **API Configurations → Resources**. Ở đây chỉ xem, không sửa.

![Resources mặc định](anh/api/04-resources.png)

WSO2 tạo sẵn 5 resource. Dữ liệu trong DB:

```
apim_db.AM_API_URL_MAPPING (API 4)
 http_method | url_pattern | auth_scheme | throttling_tier
 GET         | /*          | Any         | Unlimited
 PUT         | /*          | Any         | Unlimited
 POST        | /*          | Any         | Unlimited
 DELETE      | /*          | Any         | Unlimited
 PATCH       | /*          | Any         | Unlimited
```

- `/*` khớp **mọi** đường dẫn sau `/todo/1.0.0`, kể cả `/todos`. Muốn chặt hơn thì xoá `/*`, thêm đúng `GET /todos`, `POST /todos`. Request tới đường dẫn khác sẽ bị gateway từ chối.
- **Ổ khoá** ở mỗi dòng: resource đó bắt buộc có token. `auth_scheme = Any` (trên web là *Application & Application User*): nhận cả token cấp cho app (client_credentials) lẫn token cấp cho user.
- `throttling_tier = Unlimited`: giới hạn riêng cho từng resource (*Operation Level*). Ở đây là không giới hạn.

---

## A5. Deploy: đưa API lên gateway

**Bạn làm:** menu trái **Deployments**. Gateway **Default** đã được tick sẵn. Bấm **Deploy**.

| Trước khi Deploy | Ngay sau khi bấm (6 giây) | Vài phút sau |
|---|---|---|
| ![Trước Deploy](anh/api/05-deployments-truoc.png) | ![Deployment Pending](anh/api/06-deployments-sau.png) | ![Successfully Deployed](anh/api/06b-deployments-da-xac-nhan.png) |

**Phía sau.** Đây là chỗ thấy rõ nhất `cp` và `gw` nói chuyện với nhau:

```
03:37:15  ① cp tạo Revision 1: bản chụp (snapshot) của API lúc này
          ② cp đóng gói Revision 1 thành file nén cho gateway, lưu vào DB
          ③ cp ── event hub :5672: "TodoAPI rev 1 deploy lên Default" ──▶ gw
03:37:21  ④ gw tải bản đóng gói từ cp, nạp vào bộ nhớ               (log gw bên dưới)
          ⑤ gw ── báo lại "DEPLOY SUCCESS" ──▶ cp ─▶ DB
          ⑥ Publisher đọc DB: "Deployment Pending" → "Successfully Deployed"
```

**Dữ liệu thật:**

```
① apim_db.AM_REVISION + AM_DEPLOYMENT_REVISION_MAPPING
   revision_uuid                         | rev_no | gateway | deployed_time
   26a5e127-b8ff-4b7d-8760-4b3407892051  |      1 | Default | 03:37:15.553

② apim_db.AM_GW_API_ARTIFACTS + AM_GW_API_DEPLOYMENTS
   api_id       | revision_id  | time_stamp | artifact_bytes | label
   89006f27-…   | 26a5e127-…   | 03:37:15   |           2229 | Default      ← dạng nén, không đọc trực tiếp được

④ log gw
   03:37:21 Endpoint : TodoAPI--v1.0.0_APIproductionEndpoint was added to the Synapse configuration successfully
   03:37:21 Initializing API: prod--TodoAPI:v1.0.0
   03:37:21 API : prod--TodoAPI:v1.0.0 was added to the Synapse configuration successfully

⑤ apim_db.AM_GW_REVISION_DEPLOYMENT
   gateway_id | api_id     | status  | action | revision_uuid
            2 | 89006f27-… | SUCCESS | DEPLOY | 26a5e127-…

   apim_db.AM_GW_INSTANCES (các gateway đang báo "còn sống")
   gateway_uuid | gateway_id | last_updated
   d0264bf3-…   |          1 | 03:24:05     ← gw trước lần restart, không còn cập nhật
   89c120e0-…   |          2 | 03:42:37     ← gw hiện tại, cập nhật đều đặn
```

**Vì sao có từng thứ:**
- **Revision:** sau khi deploy, bạn sửa API thoải mái mà gateway vẫn chạy bản cũ, chỉ khi bấm Deploy revision mới thì gateway mới đổi. Sai thì *Restore* về revision cũ.
- **Đóng gói lưu trong DB:** `gw` không đọc `apim_db`. Nó được báo qua event hub rồi tải bản đóng gói qua `cp`.
  `gw` khởi động lại thì tự tải lại. Đã thử `docker compose restart gw`: log `03:46:12 Initializing API: prod--TodoAPI:v1.0.0` ngay sau khi khởi động xong. Gọi không token thì được 401 (API đã có), không phải 404.
- **`gw` giữ API trong bộ nhớ:** thư mục `synapse-configs/default/api/` của `gw` vẫn chỉ có `_OpenService_.xml`, không có file TodoAPI.
- **Gateway báo ngược:** nhờ đó Publisher biết bản nào đang thật sự chạy trên gateway nào.
- **Gateway Access URL** hiện `http://localhost:8280` và `https://localhost:8243`: lấy từ `[[apim.gateway.environment]]` trong `wso2/cp/.../deployment.toml`.
  Compose chỉ mở cổng `8243`, nên từ máy bạn **chỉ gọi được bằng `https://localhost:8243`**.

---

## A6. Publish: cho API hiện trên DevPortal

**Bạn làm:** menu trái **Lifecycle**, bấm **Publish**.

| Trước | Sau |
|---|---|
| ![Lifecycle trước Publish](anh/api/07-lifecycle-truoc-publish.png) | ![Đã Publish](anh/api/08-lifecycle-da-publish.png) |

- Khung **Requirements** bên phải: muốn Publish phải có *Endpoint provided* và *Business Plan(s) selected*. Cả hai đã đạt.
- **Pre-Release**: cho hiện trên DevPortal dạng "thử nghiệm" (ô *Prototyped*).

**Phía sau:** chỉ `cp` và `db`. **Không đụng tới `gw`**, vì API đã có trên gateway từ bước Deploy.

```
apim_db.AM_API          status: CREATED → PUBLISHED
apim_db.AM_API_LC_EVENT (lịch sử, hiện ở mục History trên ảnh)
   previous_state | new_state | user_id | event_date
                  | CREATED   | admin   | 03:36:44
   CREATED        | PUBLISHED | admin   | 03:37:42
```

**Deploy ≠ Publish:**

| | Deploy | Publish |
|---|---|---|
| Đưa API tới | `gw` (cổng) | DevPortal (cửa hàng) |
| Không làm thì | gọi `/todo/1.0.0/...` bị 404 | người dùng không thấy API để subscribe |

---

# Phần B. Người dùng API: `dev1` trên DevPortal

## B1. DevPortal thấy TodoAPI

Ngay cả khi chưa đăng nhập, khách cũng thấy TodoAPI (*By: admin*, `/todo`, `1.0.0`).

![DevPortal thấy TodoAPI](anh/api/09-devportal-khach-thay-todoapi.png)

Bấm **SIGN-IN**, đăng nhập `dev1` (xem [dang-ky.md](dang-ky.md)).

---

## B2. Tạo app

**Bạn làm:** **Applications → Add new application** (hoặc mở `/devportal/applications/create`).

| Form | Sau khi SAVE |
|---|---|
| ![Form tạo app](anh/api/10-tao-app-form.png) | ![App vừa tạo](anh/api/11-app-vua-tao.png) |

| Ô | Điền | Nghĩa |
|---|---|---|
| Application Name | `TodoApp` | tên app, đại diện cho **chương trình** sẽ gọi API (web, mobile, script...) |
| Shared Quota for Application Tokens | `10PerMin` (mặc định) | **cả app** chỉ được gọi tổng cộng 10 lần/phút, cộng dồn mọi API. Phần C3 sẽ thấy nó chặn thật |
| Application Description | tuỳ ý | |

Các gói cho app có sẵn trong DB:

```
apim_db.AM_POLICY_APPLICATION
 name      | quota      | mỗi
 10PerMin  |         10 | 1 phút
 20PerMin  |         20 | 1 phút
 50PerMin  |         50 | 1 phút
 Unlimited | 2147483647 | 1 phút
```

**Dữ liệu sau khi SAVE:**

```
apim_db.AM_APPLICATION
 application_id | name               | application_tier | status   | chủ
              1 | DefaultApplication | Unlimited        | APPROVED | admin
              4 | DefaultApplication | Unlimited        | APPROVED | dev1
              6 | TodoApp            | 10PerMin         | APPROVED | dev1
```

- `DefaultApplication`: WSO2 **tự tạo** cho mỗi user ngay lần đầu vào DevPortal.
- `APPROVED`: không cần ai duyệt. Có thể bật quy trình duyệt (workflow), khi đó app sẽ chờ admin duyệt.

---

## B3. Subscribe TodoAPI

**Bạn làm:** trong app, menu trái **Subscriptions → SUBSCRIBE**, chọn TodoAPI, gói **Unlimited**, bấm **SUBSCRIBE**.

| Hộp chọn API | Sau khi subscribe |
|---|---|
| ![Hộp subscribe](anh/api/12-subscribe-dialog.png) | ![Đã subscribe](anh/api/13-da-subscribe.png) |

**Dữ liệu:**

```
apim_db.AM_SUBSCRIPTION
 app     | api_name | gói       | sub_status | created_by | created_time
 TodoApp | TodoAPI  | Unlimited | UNBLOCKED  | dev1       | 03:38:56
```

- **Gói trong ô (Business Plan)** chỉ gồm các gói admin đã chọn cho API ở Publisher. Mặc định chỉ có `Unlimited`.
  DB còn sẵn nhiều gói khác (`Bronze` 1000/phút, `Silver` 2000/phút, `Gold` 5000/phút...), muốn dùng thì admin phải tick ở *Business Plans* của API.
- **Có 2 lớp giới hạn:** gói của subscription (TodoApp gọi TodoAPI: Unlimited) **và** gói của app (TodoApp: 10PerMin). Lớp nào chạm trần trước thì bị chặn.
- `UNBLOCKED`: admin có thể khoá riêng một subscription trên Publisher mà không đụng tới app.
- `cp` báo `gw` qua event hub: từ giờ `gw` biết "TodoApp được gọi TodoAPI".

---

## B4. Trang Production Keys

**Bạn làm:** menu trái **Production Keys → OAuth2 Tokens**.

![Production Keys trước khi tạo](anh/api/14-production-keys-truoc.png)

- *Production Key and Secret is not generated*: app chưa có key.
- **Token Endpoint `https://localhost:9443/oauth2/token`**: lấy token ở `cp` (Key Manager).
- **Grant Types**: các cách lấy token mà app được dùng. Mặc định tick *Password* và *Client Credentials*.
  - **Client Credentials**: app tự lấy token bằng key + secret, không cần user. Phần C dùng cách này.
  - **Password**: app gửi kèm username/password của user.
  - **Code**: kiểu "Đăng nhập bằng..." như DevPortal đã làm ở [dang-ky.md](dang-ky.md). Cần **Callback URL**.
- *Production* và *Sandbox*: 2 bộ key riêng. Gateway *Default* kiểu `hybrid` nhận cả hai.

---

## B5. Generate Keys → tạo secret

**Bạn làm:** bấm **GENERATE KEYS**. Một hộp thoại hỏi mô tả và thời hạn của secret. Bấm **CREATE**.

![Hộp tạo secret](anh/api/15-tao-secret-dialog.png)

WSO2 4.7 cho **một app có nhiều secret**, mỗi secret có hạn riêng (mặc định 90 ngày). Thay secret thì tạo cái mới, rồi xoá cái cũ, không làm gián đoạn chương trình đang chạy.

---

## B6. Secret chỉ hiện một lần

![Secret chỉ hiện một lần (đã che)](anh/api/16-secret-chi-hien-1-lan-da-che.png)

*"Please make a note of the generated consumer secret value as it will be displayed only once."*: đóng hộp này là **không xem lại được nữa**. Quên thì bấm **NEW SECRET** tạo cái khác.

**Phía sau:** Key Manager (trong `cp`) tạo một **OAuth app** cho TodoApp:

```
apim_db.AM_APPLICATION_KEY_MAPPING     (nối app DevPortal ↔ OAuth app bên Key Manager)
 key_type   | state     | key_manager          | consumer_key
 PRODUCTION | COMPLETED | Resident Key Manager | j8Nrgu…

apim_db.IDN_OAUTH_CONSUMER_APPS         (OAuth app bên Key Manager)
 app_name                                             | grant_types
 dev1_6543dff6-e4b9-44ee-ab15-d3b5af89514d_PRODUCTION | password client_credentials

apim_db.IDN_OAUTH_CONSUMER_SECRETS      (các secret của OAuth app)
 description                 | het_han
 secret đầu tiên của TodoApp | 2027-03-18 03:39:36
```

- **Consumer key** giống "tên đăng nhập" của app, **consumer secret** giống "mật khẩu" của app.
- Tên OAuth app = `<chủ app>_<mã app>_<PRODUCTION|SANDBOX>`.

> **Lưu ý (kiểm tra thật):** cột `secret_value` trong `IDN_OAUTH_CONSUMER_SECRETS` **giống hệt secret thật**: secret được lưu **nguyên văn**.
> Cấu hình mặc định để `EncryptPersistedTokens = False` (thấy trong cấu hình Key Manager mà `cp` gửi cho `gw`).
> Ai đọc được Postgres là đọc được secret, nên đừng mở cổng `db` ra ngoài.

---

## B7. Trang keys sau khi tạo

![Keys đã tạo (key đã che)](anh/api/17-keys-da-tao.png)

- **Consumer Key**: xem lại được bất cứ lúc nào.
- **Consumer Secrets**: chỉ còn hiện `tmu*****` (3 ký tự đầu), cùng mô tả và hạn.
- **GENERATE ACCESS TOKEN**: lấy thử token ngay trên web. **CURL TO GENERATE ACCESS TOKEN**: hiện sẵn lệnh `curl` như ở C1.

---

# Phần C. Gọi API: `dev1` dùng `curl`

## C1. Lấy token (Luồng 5)

```bash
curl -k -u '<CONSUMER_KEY>:<CONSUMER_SECRET>' \
     -d 'grant_type=client_credentials' \
     https://localhost:9443/oauth2/token
```

Trả về (token đã cắt):

```json
{"access_token": "eyJ4NXQiOiJZMkUxWXps…(1220 ký tự)", "scope": "default", "token_type": "Bearer", "expires_in": 3600}
```

Token là **JWT**: 3 phần nối bằng dấu chấm, `header.payload.chữ-ký`. Hai phần đầu chỉ là base64, ai cũng đọc được:

```
header  : {"alg": "RS256", "typ": "at+jwt", "kid": "Y2E1Yzli…", "x5t": "Y2E1Yzli…"}
payload : {
  "iss": "https://localhost:9443/oauth2/token",   ← ai cấp: Key Manager trong cp
  "sub": "943d17…",                               ← chủ app: đúng um_user_id của dev1 trong shared_db.UM_USER
  "aut": "APPLICATION",                           ← token cấp cho app (client_credentials), không cho user
  "client_id": "j8Nrgu…",  "azp": "j8Nrgu…",  "aud": "j8Nrgu…"   ← consumer key của TodoApp
  "scope": "default",
  "iat": 03:40:46,  "nbf": 03:40:46,  "exp": 04:40:46             ← hiệu lực 1 giờ
  "jti": "ae908a…"                                ← mã riêng của token này
}
```

- **Chữ ký** (phần thứ 3) do `cp` ký bằng **khoá riêng** (`alg RS256`). `gw` kiểm tra bằng **khoá công khai** lấy ở `https://cp:9443/oauth2/jwks`, chọn khoá theo `kid`.
  Đây chính là địa chỉ phải sửa trong `wso2/cp/.../deployment.toml` (xem tach-wso2.md).
- Sửa một ký tự trong token là chữ ký sai, `gw` trả 401 (đã thử ở tach-wso2.md, Luồng 6).
- **Đừng dán token thật lên chỗ công khai:** ai có token là gọi được API tới khi hết hạn hoặc bị thu hồi.

---

## C2. Gọi API qua gateway (Luồng 6)

```bash
curl -k https://localhost:8243/todo/1.0.0/todos                                    # 1) không token
curl -k -H "Authorization: Bearer $TOKEN" https://localhost:8243/todo/1.0.0/todos  # 2) GET
curl -k -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
     -d '{"title":"Học WSO2"}' https://localhost:8243/todo/1.0.0/todos             # 3) POST
curl -k -H "Authorization: Bearer $TOKEN" https://localhost:8243/todo/1.0.0/todos  # 4) GET
```

Kết quả thật:

```
1) {"code":"900902","message":"Missing Credentials",...}   [401]
2) []                                                       [200]
3) {"id":1,"title":"Học WSO2","done":false}                 [201]
4) [{"id":1,"title":"Học WSO2","done":false}]               [200]
```

Log của `todo` (server.js in ra tên các header nhận được):

```
GET /todos  | header: activityid, accept, host, connection, user-agent
POST /todos | header: activityid, accept, content-type, transfer-encoding, host, connection, user-agent
GET /todos  | header: activityid, accept, host, connection, user-agent
```

- Lần 1 không tới `todo`: `gw` chặn ngay, log `todo` không có dòng nào.
- Đường dẫn bị đổi: `/todo/1.0.0/todos` ở gateway thành `/todos` ở backend. `gw` cắt bỏ phần context + version.
- **Không có header `authorization`**: `gw` không chuyển token xuống backend (`remove_outbound_auth_header = true`).
- `activityid`: mã theo dõi request do `gw` gắn thêm.
- Dữ liệu `"Học WSO2"` nằm trong RAM của `todo`: restart container `todo` là mất (xem `todo/server.js`).

---

## C3. Bị chặn vì vượt gói (Luồng 7)

TodoApp có gói app **10PerMin** (B2). Gọi liên tục 14 lần, mỗi lần cách nhau 0,4 giây:

```
lần  giờ (máy, UTC+7)  kết quả
 1   10:41:05.693      200
 …   …                 200
11   10:41:10.350      200
12   10:41:10.811      429  {"code":"900803","message":"Message throttled out",
13   10:41:11.280      429   "description":"You have exceeded your quota .You can access API after
14   10:41:11.743      429   2026-Dec-18 03:42:00+0000 UTC", ...}

03:42:01 UTC (sang phút mới)  200
```

**Phía sau:**

```
mỗi lượt:  gw ── "TodoApp vừa gọi TodoAPI" ── :9611 ──▶ tm      (gw không tự đếm)
                                                       tm đếm theo phút: 11 > 10
           gw ◀── "chặn TodoApp tới 03:42:00" ── :5672 ── tm
lượt sau:  gw trả 429 ngay, không chuyển tới todo
03:42:00:  hết khung phút, gọi lại được
```

- **Lọt 11 lần chứ không phải 10:** `tm` đếm và gửi quyết định chặn **sau khi** lượt thứ 11 đã đi qua. Có một độ trễ nhỏ vì việc đếm nằm ở container khác.
- **Khung tính theo phút đồng hồ:** "được gọi lại sau 03:42:00". 3 lượt gọi ở C2 rơi vào phút 03:40, nên không tính vào phút 03:41.
- Bị chặn ở đây là **gói của app** (10PerMin), không phải gói subscription (Unlimited).
- Không muốn bị chặn: tạo app với gói `Unlimited`, hoặc sửa app (EDIT) đổi gói.

---

## C4. Thu hồi token (Luồng 8)

```bash
curl -k -u '<CONSUMER_KEY>:<CONSUMER_SECRET>' -d "token=$TOKEN" https://localhost:9443/oauth2/revoke
```

Kết quả thật (gọi lại API mỗi 0,5 giây sau khi thu hồi):

```
trước khi thu hồi        200
thu hồi lúc 03:42:10.04  200   (cp nhận lệnh)
  sau 0,5 giây           200   ← gw chưa biết
  sau 1,0 giây           200   ← gw chưa biết
  sau 1,5 giây           401   {"code":"900901","message":"Invalid Credentials","description":"Invalid JWT token..."}
  sau 2,0 → 3,0 giây     401
```

**Phía sau:**

```
① cp (Key Manager) đánh dấu token bị thu hồi ─▶ apim_db.AM_REVOKED_JWT
② cp ── event hub :5672: "token này bị thu hồi" ──▶ gw ghi nhớ
③ gw: token vẫn đúng chữ ký, chưa hết hạn, nhưng nằm trong danh sách thu hồi → 401
```

```
apim_db.AM_REVOKED_JWT
 uuid    | het_han_cua_token_utc | token_type | luc_thu_hoi_utc
 1a75e7… | 04:40:46              | JWT        | 03:42:10.05
```

- **Có độ trễ khoảng 1,5 giây:** trong lúc tin báo đi từ `cp` qua event hub sang `gw`, token vẫn dùng được.
- `het_han_cua_token` = đúng `exp` của token (C1). Qua thời điểm đó token tự hết hạn, nên danh sách thu hồi chỉ cần giữ tới lúc ấy.
- Log `gw` lúc bị từ chối: `JWTValidator Invalid JWT token` + `API authentication failure due to Invalid Credentials`.

---

## Tóm tắt: thao tác nào, container nào, dữ liệu vào đâu

| Thao tác | Ai làm | Container | Ghi vào (`apim_db` trừ khi ghi khác) |
|---|---|---|---|
| Tạo API | admin | cp | `AM_API` (CREATED), `AM_API_URL_MAPPING` |
| Deploy | admin | cp → gw → cp | `AM_REVISION`, `AM_GW_API_ARTIFACTS`, `AM_DEPLOYMENT_REVISION_MAPPING`; gw báo lại `AM_GW_REVISION_DEPLOYMENT` |
| Publish | admin | cp | `AM_API` (PUBLISHED), `AM_API_LC_EVENT` |
| Tạo app | dev1 | cp (báo gw) | `AM_APPLICATION` |
| Subscribe | dev1 | cp (báo gw) | `AM_SUBSCRIPTION` |
| Generate keys | dev1 | cp (Key Manager) | `AM_APPLICATION_KEY_MAPPING`, `IDN_OAUTH_CONSUMER_APPS`, `IDN_OAUTH_CONSUMER_SECRETS` |
| Lấy token | curl | cp | (token ký bằng khoá riêng của cp) |
| Gọi API | curl | gw → todo; gw ↔ tm | không ghi DB |
| Bị chặn | | tm → gw | không ghi DB |
| Thu hồi token | curl | cp → gw | `AM_REVOKED_JWT` |

**Tự kiểm tra:**

```bash
docker compose exec db psql -U wso2carbon -d apim_db -c "select api_name, status from am_api"
docker compose exec db psql -U wso2carbon -d apim_db -c "select name, application_tier from am_application"
docker compose exec db psql -U wso2carbon -d apim_db -c "select tier_id, sub_status from am_subscription"
docker compose logs gw | grep TodoAPI
```

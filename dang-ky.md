# Đăng ký tài khoản và đăng nhập DevPortal, từng màn hình

Tài liệu này đi qua **từng màn hình**, mỗi màn hình trả lời 3 câu:
**bạn làm gì** → **phía sau chạy những gì** → **dữ liệu ghi vào đâu**.

Ảnh được chụp tự động (trình duyệt chạy ẩn) trên stack tách 3 phần ngày 18/12/2026.
Tài khoản mẫu tạo ra: `dev1` / `Dev1@Pass123` (tài khoản lab).

Xem trước [tach-wso2.md](tach-wso2.md) để biết `cp`, `gw`, `tm`, `db` là gì.

---

## Ai tham gia

Đăng ký và đăng nhập **chỉ có `cp` và `db`**. `gw`, `tm` không tham gia (chúng chỉ lo request gọi API).

```
trình duyệt
   │
   ├──▶ cp  /devportal                 DevPortal: giao diện web cho người dùng API
   ├──▶ cp  /oauth2/authorize          Key Manager: điểm bắt đầu đăng nhập (OAuth2)
   ├──▶ cp  /authenticationendpoint    Key Manager: trang đăng nhập
   ├──▶ cp  /accountrecoveryendpoint   Key Manager: trang đăng ký, quên mật khẩu
   └──▶ cp  /publisher                 Publisher
            │
            ▼
           db
            ├── shared_db : user, thuộc tính, role      (bảng UM_*)
            └── apim_db   : code, token đăng nhập       (bảng IDN_OAUTH2_*)
```

**Vì sao trang đăng nhập không nằm trong DevPortal?**
DevPortal, Publisher, Admin là 3 trang web khác nhau, nhưng dùng chung **một** chỗ đăng nhập là Key Manager. Nhờ vậy:
- mật khẩu chỉ gõ vào Key Manager, DevPortal không bao giờ thấy mật khẩu;
- đăng nhập một lần là dùng được cả 3 trang (gọi là SSO, xem [Bước 7](#bước-7-mở-publisher-bằng-dev1)).

Cách làm này là chuẩn **OAuth2 / OpenID Connect**, giống nút "Đăng nhập bằng Google" trên các trang web khác.

---

## Bước 1. Mở DevPortal

**Bạn làm:** mở `https://localhost:9443/devportal`.

![DevPortal khi chưa đăng nhập](anh/dang-ky/01-devportal-chua-dang-nhap.png)

**Phía sau:**
- Trình duyệt → `cp`. DevPortal hỏi `cp` danh sách API đã Publish.
- Chưa đăng nhập vẫn xem được danh sách API (chế độ khách). Ở đây trống vì DB mới, chưa ai Publish gì.
- Góc trên bên phải có nút **SIGN-IN**.

**Dữ liệu:** chỉ đọc, chưa ghi gì.

---

## Bước 2. Bấm SIGN-IN → sang trang đăng nhập của Key Manager

**Bạn làm:** bấm **SIGN-IN**.

![Trang đăng nhập của Key Manager](anh/dang-ky/02-trang-dang-nhap-key-manager.png)

**Phía sau:** trình duyệt bị chuyển tiếp mấy lần rồi dừng ở trang đăng nhập:

```
DevPortal                               "tôi không tự đăng nhập, gửi bạn sang Key Manager"
   ▼
/oauth2/authorize?...                   Key Manager: mở một phiên đăng nhập đang chờ
   ▼
/authenticationendpoint/login.do?...    trang đăng nhập (ảnh trên)
```

(Địa chỉ trang đăng nhập có `commonAuthCallerPath=/oauth2/authorize`, tức là trình duyệt vừa đi qua `/oauth2/authorize`.)

Địa chỉ trang đăng nhập (đã rút gọn) mang theo toàn bộ "lý lịch" của lần đăng nhập này:

```
https://localhost:9443/authenticationendpoint/login.do
  ?client_id=A685xs7mVfiPjtx4Ala_mL53vDsa
  &sp=apim_devportal
  &response_type=code
  &redirect_uri=https://localhost:9443/devportal/services/auth/callback/login
  &scope=apim:admin apim:api_key apim:app_import_export apim:app_manage
         apim:store_settings apim:sub_alert_manage apim:sub_manage apim:subscribe openid
  &state=/apis
  &tenantDomain=carbon.super
  &sessionDataKey=5ad843e2-...
```

| Tham số | Nghĩa | Vì sao có |
|---|---|---|
| `client_id`, `sp=apim_devportal` | Chính DevPortal cũng là một "app" đăng ký với Key Manager, tên `apim_devportal` | `cp` tự tạo app này lúc khởi động lần đầu. Key Manager cần biết ai đang xin đăng nhập |
| `response_type=code` | Đăng nhập xong, Key Manager trả về một **mã dùng một lần** (code), không trả token thẳng ra trình duyệt | An toàn hơn: token không lộ trên thanh địa chỉ |
| `redirect_uri` | Đăng nhập xong thì gửi trình duyệt về đâu | Key Manager chỉ gửi về địa chỉ đã đăng ký sẵn cho `apim_devportal` |
| `scope` | Các quyền DevPortal **xin** | Xin là một chuyện, được cấp bao nhiêu còn tuỳ role của user (xem [Bước 6](#bước-6-đăng-nhập-bằng-dev1)) |
| `state=/apis` | Trang cần quay lại sau khi đăng nhập | Để về đúng chỗ bạn đang đứng |
| `tenantDomain=carbon.super` | Tenant mặc định ("super tenant") | WSO2 có thể chứa nhiều "công ty" (tenant) trên một server |
| `sessionDataKey` | Mã của phiên đăng nhập đang chờ, lưu trong `cp` | Để `cp` nối trang này với lần `/oauth2/authorize` vừa rồi |

**Dữ liệu:** `cp` giữ phiên đang chờ (`sessionDataKey`), chưa ghi user hay token nào.

---

## Bước 3. Bấm Create Account → nhập username

**Bạn làm:** bấm **Create Account**, nhập username, ví dụ `dev1`, rồi bấm **Proceed to Self Register**.

![Nhập username](anh/dang-ky/03-nhap-username.png)

**Phía sau:**
- Trình duyệt sang `/accountrecoveryendpoint/register.do`. Đây là trang đăng ký của Key Manager, vẫn nằm trong `cp`.
- Địa chỉ **mang theo toàn bộ tham số ở Bước 2**, thêm `callback=.../authenticationendpoint/login.do?...`.
  Nhờ vậy đăng ký xong, bạn được đưa về đúng trang đăng nhập đang dở, và đăng nhập xong vẫn về đúng DevPortal.

**Quy tắc username** (đọc từ cấu hình trong container):
- 3–30 ký tự, không có dấu cách (`UsernameJavaRegEx = ^[\S]{3,30}$` trong `user-mgt.xml`).
- **Không gõ `@`**: WSO2 hiểu phần sau `@` là tenant. Ô thông báo màu xanh *"If you do not specify a tenant domain..."* nói đúng điều này: không ghi tenant thì vào super tenant, cùng chỗ với `admin`.

**Dữ liệu:** chưa ghi gì, username chỉ được chuyển sang màn hình sau.

---

## Bước 4. Điền form "Create New Account"

**Bạn làm:** điền thông tin, tick ô *Privacy Policy*.

| Form trống | Form đã điền (mật khẩu bị che) |
|---|---|
| ![Form trống](anh/dang-ky/04-form-tao-tai-khoan.png) | ![Form đã điền](anh/dang-ky/05-form-da-dien.png) |

**Mỗi ô là một "claim"**, tức một thuộc tính của user có tên chuẩn. Tên thật của các ô (lấy từ trang web):

| Ô trên form | Bắt buộc | Tên claim (tên ô) | Lưu vào DB với tên |
|---|---|---|---|
| First Name | có | `http://wso2.org/claims/givenname` | `givenName` |
| Last Name | có | `http://wso2.org/claims/lastname` | `sn` |
| Email | có | `http://wso2.org/claims/emailaddress` | `mail` |
| Organization | | `http://wso2.org/claims/organization` | `organizationName` |
| Telephone, Country, Mobile, URL | | `.../telephone`, `.../mobile`, `.../url`... | (để trống thì không lưu) |
| Password, Confirm password | có | | không lưu dạng chữ, xem Bước 5 |

**Vì sao lại là "claim":**
- WSO2 gọi mọi thông tin về user là claim. Tên lưu trong DB (`givenName`, `sn`, `mail`) là tên thuộc tính chuẩn kiểu LDAP, nên có đổi kho user (DB, LDAP, Active Directory) thì claim vẫn giữ nguyên.
- Sau này có thể bật để gateway nhét các claim này vào JWT gửi xuống backend: backend biết ai đang gọi mà không cần tự quản lý user.

**Quy tắc mật khẩu:** 5–30 ký tự, không có dấu cách (`PasswordJavaRegEx = ^[\S]{5,30}$`).

**Ô Privacy Policy:** phải tick thì mới bấm Register được. Sau khi đăng ký, mình **không thấy** bản ghi đồng ý nào của `dev1` trong các bảng `CM_RECEIPT*` (bảng lưu đồng ý trong `apim_db`).

---

## Bước 5. Bấm Register → tài khoản được tạo

**Bạn làm:** bấm **Register**.

![Đăng ký thành công](anh/dang-ky/06-dang-ky-thanh-cong.png)

**Phía sau** (`/accountrecoveryendpoint/processregistration.do`):

```
① kiểm tra: username chưa ai dùng, mật khẩu đúng quy tắc, 2 ô mật khẩu khớp
② shared_db.UM_USER               thêm 1 dòng: dev1 + mật khẩu ĐÃ BĂM + salt
③ shared_db.UM_USER_ATTRIBUTE     thêm các claim: givenName, sn, mail, organizationName...
④ shared_db.UM_HYBRID_USER_ROLE   gán role Internal/subscriber, Internal/selfsignup
⑤ không gửi email, không khoá tài khoản → dùng được ngay
```

**Dữ liệu thật trong DB sau khi bấm Register:**

Trước khi đăng ký, `UM_USER` chỉ có `admin` và `apim_reserved_user` (user nội bộ WSO2 tự tạo). Sau khi đăng ký:

```
UM_USER
 um_id | um_user_id                           | um_user_name | um_user_password | có salt
     3 | 943d1750-2ff6-4dce-8aed-f37ea6af553c | dev1         | L9dPxPX/kEdi…    | có

UM_USER_ATTRIBUTE (của dev1)
 givenName        | Dev
 mail             | dev1@example.com
 organizationName | Lab
 scimId           | 943d1750-2ff6-4dce-8aed-f37ea6af553c
 sn               | One
 uid              | dev1

UM_HYBRID_USER_ROLE (role)
 dev1  | Internal/selfsignup, Internal/subscriber
 admin | Internal/creator, publisher, subscriber, devops, analytics, observer, integration_dev
```

**Vì sao có từng thứ:**
- **Mật khẩu băm + salt:** DB không lưu mật khẩu thật. Lúc đăng nhập, WSO2 băm mật khẩu bạn gõ với cùng salt rồi so sánh. Lộ DB cũng không đọc ra được mật khẩu.
- **`um_user_id` / `scimId`:** mã định danh không đổi của user. Đổi username vẫn còn mã này. SCIM là chuẩn API quản lý user.
- **`Internal/subscriber`:** role mặc định cho người **tự đăng ký**, cấu hình trong `tenant-conf.json` của bộ cài (`"SelfSignUp": {"SignUpRoles": ["Internal/subscriber"]}`). Role này chỉ cho dùng DevPortal.
- **`Internal/selfsignup`:** WSO2 tự gán thêm, để đánh dấu tài khoản tự đăng ký.
- **Không email, không khoá:** cấu hình mặc định `send_confirmation_on_creation = false`, `lock_on_creation = false`. Lab không có máy chủ email.

**Tự kiểm tra:**

```bash
docker compose exec db psql -U wso2carbon -d shared_db -c "select um_user_name, um_changed_time from um_user"
docker compose exec db psql -U wso2carbon -d shared_db -c "select um_user_name, um_role_id from um_hybrid_user_role"
```

---

## Bước 6. Đăng nhập bằng dev1

**Bạn làm:** bấm **Close**, bạn sẽ về lại trang đăng nhập ở Bước 2. Nhập `dev1` + mật khẩu, bấm **Continue**.

| Trang đăng nhập | Vào DevPortal với tên dev1 |
|---|---|
| ![Đăng nhập dev1](anh/dang-ky/07-dang-nhap-dev1.png) | ![DevPortal của dev1](anh/dang-ky/08-devportal-da-dang-nhap-dev1.png) |

**Phía sau:** đây là luồng OAuth2 *authorization code*:

```
① trình duyệt ─ dev1 + mật khẩu ─▶ Key Manager (cp)
                                   băm mật khẩu với salt, so với UM_USER ─ đúng
                                   tạo phiên đăng nhập (cookie trên trình duyệt) ← dùng cho SSO
② Key Manager ─ chuyển trình duyệt về redirect_uri ─▶ /devportal/services/auth/callback/login?code=...&state=/apis
                                   (code lưu ở apim_db.IDN_OAUTH2_AUTHORIZATION_CODE)
③ DevPortal (phía server, trong cp) ─ đổi code lấy token ─▶ Key Manager
                                   code chuyển sang INACTIVE (chỉ dùng được 1 lần)
                                   token lưu ở apim_db.IDN_OAUTH2_ACCESS_TOKEN, hạn 3600 giây
④ DevPortal giữ token trong cookie, chuyển bạn về /apis, góc phải hiện "dev1"
   Từ giờ mỗi thao tác trên DevPortal = gọi REST API của cp kèm token này
```

**Xin quyền và được cấp quyền:** ở Bước 2, DevPortal **xin** 9 quyền (scope). `dev1` chỉ là `subscriber`, nên được cấp:

```
xin   : apim:admin  apim:api_key  apim:app_import_export  apim:app_manage  apim:store_settings
        apim:sub_alert_manage  apim:sub_manage  apim:subscribe  openid
cấp   :             apim:api_key                          apim:app_manage  apim:store_settings
        apim:sub_alert_manage  apim:sub_manage  apim:subscribe  openid
bị bỏ : apim:admin, apim:app_import_export   (dev1 không có role đủ quyền)
```

Với các quyền được cấp, `dev1` tạo app, subscribe, lấy key được, nhưng không làm việc quản trị được.

**Dữ liệu thật** (`apim_db`, sau khi đăng nhập):

```
IDN_OAUTH2_AUTHORIZATION_CODE   apim_devportal | INACTIVE  (đã đổi lấy token)
IDN_OAUTH2_ACCESS_TOKEN         apim_devportal | authorization_code | ACTIVE | 3600 giây
```

---

## Bước 7. Mở Publisher bằng dev1

**Bạn làm:** đang đăng nhập `dev1`, mở `https://localhost:9443/publisher`.

![Publisher từ chối dev1](anh/dang-ky/09-publisher-403-dev1.png)

**Phía sau:**

```
① Publisher cũng chuyển sang Key Manager như Bước 2 (app tên apim_publisher)
② Key Manager thấy trình duyệt ĐÃ có phiên đăng nhập (cookie ở Bước 6)
   → không hỏi mật khẩu nữa, cấp code luôn                          ← đây là SSO
③ Publisher đổi code lấy token, nhưng token chỉ có quyền:  openid
   (thiếu apim:api_view, apim:api_create... vì dev1 không có role creator / publisher)
④ Publisher thấy token không đủ quyền → "Error 403 : Forbidden"
```

**Dữ liệu thật:** `dev1` giờ có 2 token, token Publisher cấp sau token DevPortal **9 giây** và không phải gõ lại mật khẩu:

```
app            | grant_type         | lúc tạo  | quyền được cấp
apim_devportal | authorization_code | 03:29:26 | apim:api_key apim:app_manage apim:store_settings
               |                    |          | apim:sub_alert_manage apim:sub_manage apim:subscribe openid
apim_publisher | authorization_code | 03:29:35 | openid
```

**Ý nghĩa:** đây chính là sự phân chia hai vai:
- **người làm API** (`admin`, hoặc user có role `creator` / `publisher`) dùng Publisher;
- **người dùng API** (người tự đăng ký, role `subscriber`) dùng DevPortal: tự tạo app, tự subscribe, tự lấy key, không cần admin cấp tay.

---

## Tóm tắt: thao tác nào, dữ liệu vào đâu

| Thao tác | Trang (trong `cp`) | Ghi vào | Bảng |
|---|---|---|---|
| Mở DevPortal | `/devportal` | không | |
| Bấm SIGN-IN | `/oauth2/authorize` → `/authenticationendpoint/login.do` | bộ nhớ `cp` (phiên chờ) | |
| Create Account, nhập username | `/accountrecoveryendpoint/register.do` | không | |
| Bấm Register | `/accountrecoveryendpoint/processregistration.do` | `shared_db` | `UM_USER`, `UM_USER_ATTRIBUTE`, `UM_HYBRID_USER_ROLE` |
| Đăng nhập | `/authenticationendpoint` → `/devportal/services/auth/callback/login` | `apim_db` | `IDN_OAUTH2_AUTHORIZATION_CODE`, `IDN_OAUTH2_ACCESS_TOKEN` |
| Mở Publisher (đã đăng nhập) | `/publisher` | `apim_db` | thêm 1 token (chỉ có `openid`) |

Bước tiếp theo, tạo app, subscribe, lấy token, gọi API qua `gw`: xem **Luồng 4 → 6** trong [tach-wso2.md](tach-wso2.md).

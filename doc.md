docker build -t todo-mini ./todo


-t todo-mini: đặt tên (tag) cho image là todo-mini (mặc định tag là latest, tức todo-mini:latest).

./todo: build context, là thư mục todo nằm trong thư mục hiện tại. Docker tìm file Dockerfile trong ./todo và chỉ được COPY những file nằm trong thư mục này. Vì vậy server.js phải nằm ở ./todo/server.js.

docker run -d --name todo-test -p 127.0.0.1:3000:3000 todo-mini
Tạo và chạy container từ image todo-mini:

-d (detached): chạy nền, không chiếm terminal.
--name todo-test: đặt tên container là todo-test để dễ quản lý (nếu không, Docker tự đặt tên ngẫu nhiên).
-p 127.0.0.1:3000:3000: ánh xạ cổng theo dạng IP_máy:cổng_máy:cổng_container. Nghĩa là cổng 3000 của container được mở ở cổng 3000 trên máy, nhưng chỉ ở địa chỉ 127.0.0.1 (localhost).
todo-mini: tên image để chạy.

docker compose up -d
up: dựng mọi thứ trong compose.yaml 
Nó làm lần lượt:

Build hoặc tải image nếu máy chưa có.
Tạo mạng abc_default nếu chưa có.
Tạo container nếu chưa có, hoặc tạo lại cái nào bạn vừa sửa cấu hình.
Khởi động các container.
-d: chạy nền (detached)
ocker compose up -d --build
up chỉ build khi máy chưa có image. Đã có rồi thì nó dùng lại luôn, không kiểm tra xem code  có đổi hay không


docker compose exec apim bash
Chạy lệnh bash bên trong một container đang chạy của service tên apim:

docker compose: làm việc theo file compose trong thư mục hiện tại.
exec: chạy thêm một lệnh vào container đang có sẵn (không tạo container mới).
apim: tên service được khai báo trong file compose, không phải tên container.
bash: lệnh cần chạy, tức mở một terminal bash tương tác bên trong container.


docker là gì

docker là chương trình dòng lệnh chính  để làm việc với Docker

docker  build    ...   → build image
docker  run      ...   → chạy container
docker  ps              → liệt kê container
docker  images          → liệt kê image
docker  compose  ...   → làm việc với nhiều container qua file compose

docker compose là gì

compose là một nhóm lệnh con của docker, dùng để quản lý nhiều container cùng lúc dựa trên một file cấu hình (compose.yaml).


docker   compose   exec   apim   bash
  │         │        │      │      │
chương    nhóm     hành   đối    lệnh cần chạy
trình     lệnh     động   tượng  trong container
chính

đây là kiểu chưa có volume nào, nên mọi thay đổi bên trong container sẽ mất khi container bị xóa.



[server]	Tên máy chủ (localhost), vai trò default (chạy tất cả thành phần trong một tiến trình)
[super_admin]	Tài khoản quản trị mặc định: admin / admin (dùng để đăng nhập https://localhost:9443)
[user_store]	Nơi lưu người dùng: trong database
[database.apim_db], [database.shared_db], [database.local]	Các database, đều là H2 (database nhúng, lưu thành file trong repository/database)
[keystore.tls]	Chứng chỉ HTTPS (wso2carbon.jks, mật khẩu wso2carbon)
[apim] + [[apim.gateway.environment]]	Khai báo gateway tên Default (loại hybrid, xử lý cả token production và sandbox) cùng các endpoint của nó: 8243 (HTTPS), 9099/8099 (WebSocket)...
[apim.sync_runtime_artifacts.gateway]	Gateway nhận API từ nhãn Default
[[oauth.extensions.token_types]]	Loại access token là JWT
[apim.analytics]	Analytics đang tắt
[apim.ai]	Tính năng AI bật nhưng key để trống, nên chưa dùng được
[apim.key_manager]	Bật cách tạo API key nhẹ
[apim.cors]	Cho phép gọi API từ trình duyệt ở mọi nguồn (*) với các method và header liệt kê
[[event_handler]], [[event_listener]]	Xử lý sự kiện (đăng ký user, thu hồi token)
[service_provider]	Quy tắc đặt tên application (regex)
[oauth.grant_type.token_exchange]	Bật grant type token exchange
[encryption]	Khóa mã hóa dữ liệu nhạy cảm lưu trong database




1. Ở trang vừa vào, có dòng Let's get started!. Tìm ô REST API rồi chọn Start From Scratch.
(Nếu chỉ thấy danh sách trống thì bấm Create API trước.)

2. Điền form:

Ô	Điền
Name	TodoAPI
Context	/todo
Version	1.0.0
Endpoint	http://todo:3000



       MÁY BẠN            │      BÊN TRONG DOCKER (mạng abc_default)
                          │
  curl localhost:8243 ────┼───▶  WSO2 (abc-apim-1)
              chặng 1     │             │
        "8243:8243"       │             │  chặng 2: http://todo:3000
                          │             ▼
                          │        Todo (abc-todo-1)



Bước A. Publish (Publisher)

1.  menu trái, bấm API Configurations → Resources.
Đây là danh sách những gì WSO2 cho phép đi qua. Mỗi dòng gồm một kiểu request (GET, POST...) và một đường dẫn.


2. Deploy
Những gì vừa khai mới chỉ nằm trong Publisher, Gateway (cổng 8243) chưa biết. Deploy là gửi bản khai đó sang Gateway.
Menu trái, bấm Deployments.
Chọn gateway Default (nếu có ô để tick).
Bấm Deploy.



Chạy cả hai để thấy khác nhau

curl -s -w ' [%{http_code}]\n' localhost:3000/todos
curl -k -s -w ' [%{http_code}]\n' https://localhost:8243/todo/1.0.0/todos
Lệnh 1 ra 200: ai gọi cũng được dữ liệu.
Lệnh 2 ra 401: WSO2 chặn vì bạn chưa đưa token.
Đó là lý do dùng WSO2: Todo trong server.js không có dòng code nào kiểm tra đăng nhập, WSO2 đứng trước làm việc đó thay.

Vậy giữ cổng 3000 làm gì
Chỉ để bạn thử và so sánh trong lúc học. Làm thật thì xoá phần ports của todo trong compose.yaml, khi đó chỉ còn đường 2, không ai đi cửa sau được. WSO2 vẫn gọi Todo bình thường qua mạng abc_default


thanhle@thanhle:~$ curl -s -k -w '%{http_code}\n' localhost:3000/todos
[]200
thanhle@thanhle:~$ 

-s (silent)	Tắt thanh tiến trình và thông báo của curl, chỉ in kết quả
-w '...' (write-out)	Sau khi xong, in thêm một chuỗi theo mẫu. %{http_code} được thay bằng mã trạng thái HTTP (200, 404, 401...)
-k (insecure)	Bỏ qua kiểm tra chứng chỉ HTTPS

3. Publish
Menu trái Lifecycle → bấm Publish. Việc này đưa TodoAPI ra "cửa hàng" (DevPortal) để người dùng API nhìn thấy.


Bước B. Đăng ký một ứng dụng (sang DevPortal)

WSO2 không phát token khơi khơi. Nó cần biết ứng dụng nào xin, và ứng dụng đó được gọi API nào.


Publisher  = nơi người LÀM API khai báo    (bạn vừa xong)
DevPortal  = nơi người DÙNG API xin quyền  (làm bây giờ)
Mở https://localhost:9443/devportal, bấm Sign-in, đăng nhập admin / admin.
Vào Applications → Add New Application.
Điền:
Application Name: TodoApp
Shared Quota for Application Tokens: chọn Unlimited
Bấm Save.


Bước C. Cho TodoApp được gọi TodoAPI
Trong trang TodoApp, menu trái bấm Subscriptions.
Bấm Subscribe.
Ở dòng TodoAPI, chọn gói Unlimited rồi bấm Subscribe.

Bước D. Sinh key
Menu trái, dưới Production Keys, bấm OAuth2 Tokens (không phải Sandbox).
Ở phần Grant Types, đảm bảo Client Credentials đã được tick.
Cuộn xuống, bấm Generate Keys.
Copy Consumer Secret ngay, vì nó chỉ hiện một lần. Copy cả Consumer Key.
Key và secret giống như tên đăng nhập và mật khẩu của TodoApp. Đừng dán secret vào đây.


Consumer Secret  : AKNVpR_uRSQFe0MvS9Se52BjJm0a
Consumer Key     : iwBEIB6oRyOBr0ajHWl_KfOq8wQa

Bước E. Đổi key lấy token
Trong terminal, thay KEY và SECRET bằng giá trị bạn vừa copy (giữ dấu : ở giữa):


curl -k -u 'KEY:SECRET' -d 'grant_type=client_credentials' https://localhost:9443/oauth2/token; echo
Bạn sẽ nhận được:


{"access_token":"eyJ4NXQ...rất dài...","token_type":"Bearer","expires_in":3600}

Gọi thử
Trong trang TodoAPI trên DevPortal, menu trái bấm Try Out (hoặc API Console).
Ở ô Application, chọn TodoApp.
Bấm Get Test Key. Token sẽ tự điền vào ô. Nếu nó hỏi Consumer Secret thì dán secret bạn đã copy. Mất rồi thì vào TodoApp → OAuth2 Tokens → New Secret.
Cuộn xuống, bấm dòng GET /todos → Try it out → Execute


Publisher	người làm API	tạo TodoAPI, deploy, publish
DevPortal	người dùng API	tạo TodoApp, subscribe, lấy key, gọi thử
Admin	người quản trị	chưa dùng






Mục trong Admin	
- Rate Limiting Policies	Tạo các gói giới hạn số lần gọi	gói "Free" chỉ được 100 lần/phút
- Deny Policies	Chặn hẳn một đối tượng	chặn một IP hay một Application đang phá
- Gateways	Quản lý các gateway để deploy API lên	thêm gateway cho môi trường thật
- Key Managers	Chọn ai cấp token	dùng hệ thống đăng nhập riêng thay cho WSO2 (cấu hình C của lab cũ làm việc này)
- Tasks (duyệt yêu cầu)	Bắt một số việc phải được admin duyệt	người dùng tạo Application phải chờ duyệt
- Scope Assignments	Quy định vai trò nào được làm gì	ai được publish API





Application:	Phần mềm muốn gọi API	
Subscribe:	Đăng ký cho ứng dụng được gọi API	
Business Plan:	Gói giới hạn số lần gọi	
Consumer Key / Secret:	"Tên đăng nhập / mật khẩu" của ứng dụng	
Access Token:	Thẻ ra vào tạm thời, hết hạn sau 1 giờ	
Client Credentials:	Cách lấy token: ứng dụng đưa key và secret, nhận token	
Get Test Key:	Nút lấy token nhanh để thử



Người làm API khai báo → deploy → publish. Người dùng API tạo Application → subscribe → lấy key → đổi token → gọi.
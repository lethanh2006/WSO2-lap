# Image WSO2 gốc không có driver JDBC cho Postgres, nên thêm vào thư mục lib.
# Dùng chung cho cả 3 thành phần: compose truyền BASE_IMAGE khác nhau (acp, tm, universal-gw).
ARG BASE_IMAGE
FROM ${BASE_IMAGE}

# --checksum: tải xong mà sai mã băm (file bị sửa) thì build dừng lại
ADD --chmod=644 \
    --checksum=sha256:9776fca62dfc84f312d5c1aff9791f6f3cf56d518a8eca4a3a8dca7a95ef8881 \
    https://repo1.maven.org/maven2/org/postgresql/postgresql/42.7.15/postgresql-42.7.15.jar \
    ${WSO2_SERVER_HOME}/repository/components/lib/

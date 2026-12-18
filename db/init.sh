#!/bin/sh
# Chạy MỘT lần, khi volume dữ liệu Postgres còn trống (lần đầu docker compose up).
# Tạo 2 database WSO2 cần rồi tạo bảng bằng script lấy từ bản WSO2 4.7.0 (thư mục dbscripts/).
#   apim_db   : API, application, subscription, gói giới hạn...
#   shared_db : user, role, registry (dùng chung cho mọi node)
set -e
export PGOPTIONS='--client-min-messages=warning'   # bớt dòng NOTICE "table ... does not exist, skipping"

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres \
  -c "CREATE DATABASE apim_db" \
  -c "CREATE DATABASE shared_db"

psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d shared_db -f /dbscripts/shared_db.sql
psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d apim_db -f /dbscripts/apim_db.sql

#!/bin/sh

# Ngắt script nếu gặp bất kỳ lỗi nào
set -e

echo "Chạy Database Migrations bằng Alembic..."
alembic upgrade head

echo "Khởi tạo danh mục và tài khoản admin..."
if [ -n "$ADMIN_USERNAME" ] && [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then
  python -m app.seed
else
  python -m app.seed --catalogs-only
fi

echo "Khởi động FastAPI server..."
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"

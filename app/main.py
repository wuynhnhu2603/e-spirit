import os
from pathlib import Path
import subprocess
import sys

_ROOT = Path(__file__).resolve().parents[1]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))
if __name__ == "__main__":
    if sys.prefix == sys.base_prefix and not os.environ.get("_ESPIRIT_VENV_REEXEC"):
        for _venv_py in (_ROOT / ".venv" / "Scripts" / "python.exe", _ROOT / ".venv" / "bin" / "python"):
            if _venv_py.exists():
                _env = os.environ.copy()
                _env["_ESPIRIT_VENV_REEXEC"] = "1"
                raise SystemExit(subprocess.call([str(_venv_py), str(Path(__file__).resolve()), *sys.argv[1:]], env=_env))
    os.chdir(_ROOT)

from fastapi import FastAPI, Depends, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
# pyrefly: ignore [missing-import]
from sqlalchemy.ext.asyncio import AsyncSession
# pyrefly: ignore [missing-import]
from sqlalchemy.exc import SQLAlchemyError
# pyrefly: ignore [missing-import]
from sqlalchemy import text

from fastapi.middleware.cors import CORSMiddleware
from app.core.database import get_db
from app.core.exceptions import BaseAppException
from app.core.error_handlers import (
    app_exception_handler,
    validation_exception_handler,
    sqlalchemy_exception_handler,
    starlette_http_exception_handler,
    general_exception_handler,
)
from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.users import router as users_router
from app.api.v1.endpoints.chat import router as chat_router
from app.api.v1.endpoints.calendar import router as calendar_router
from app.api.v1.endpoints.content import public_router, admin_router

app = FastAPI(
    title="BE-Espirit API",
    description="Backend API services for BE-Espirit"
)

# Cấu hình CORS mở rộng cho phép tất cả các domain gọi API
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex="https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 1. Đăng ký các router
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Auth"])
app.include_router(users_router, prefix="/api/v1/users", tags=["Users"])
app.include_router(chat_router, prefix="/api/v1/chat", tags=["Chat"])
app.include_router(calendar_router, prefix="/api/v1/calendar", tags=["Calendar"])
app.include_router(public_router, prefix="/api/v1", tags=["Ritual guide"])
app.include_router(admin_router, prefix="/api/v1/admin", tags=["Admin content & feedback"])

frontend = Path(__file__).resolve().parents[1] / "frontend"
uploads_dir = Path(__file__).resolve().parents[1] / "uploads"
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/assets", StaticFiles(directory=frontend / "assets"), name="frontend-assets")
app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploaded-media")


@app.middleware("http")
async def asset_cache_headers(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/assets/") and "cache-control" not in response.headers:
        response.headers["Cache-Control"] = "no-cache"
    return response


async def web_page():
    return FileResponse(frontend / "index.html", headers={"Cache-Control": "no-cache"})


for page in (
    "/", "/articles", "/articles/{slug}", "/login", "/register", "/calendar", "/chat",
    "/admin/articles", "/admin/articles/new", "/admin/articles/{article_id:int}/edit",
    "/admin/feedback", "/admin/home", "/admin/account",
):
    app.add_api_route(page, web_page, methods=["GET"], include_in_schema=False)




# 2. Đăng ký các Global Exception Handlers
app.add_exception_handler(BaseAppException, app_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(SQLAlchemyError, sqlalchemy_exception_handler)
app.add_exception_handler(StarletteHTTPException, starlette_http_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)


# 3. Endpoint kiểm tra kết nối Database (Public)
@app.get("/db-check", tags=["Connected DB"])
async def db_check(
    db: AsyncSession = Depends(get_db),
):
    try:
        result = await db.execute(text("SELECT 1"))
        result.fetchone()
        return {"database": "connected"}
    except Exception as e:
        raise BaseAppException(
            message=f"Database connection failed: {str(e)}",
            details=str(e)
        )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)

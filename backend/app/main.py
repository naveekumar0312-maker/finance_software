from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.auth import router as auth_router
from app.api.routes.settings import router as settings_router
from app.api.routes.enquiries import router as enquiries_router
from app.api.routes.users import router as users_router
from app.api.routes.collections import router as collections_router
from app.api.routes.customers import router as customers_router
from app.api.routes.loans import router as loans_router
from app.api.routes.reports import router as reports_router
from app.core.config import get_settings
from app.core.logging import setup_logging


def create_app() -> FastAPI:
    settings = get_settings()
    setup_logging(settings.DEBUG)

    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        docs_url="/api/docs" if settings.DEBUG else None,
        redoc_url="/api/redoc" if settings.DEBUG else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token", "Idempotency-Key"],
    )

    app.include_router(auth_router)
    app.include_router(settings_router)
    app.include_router(enquiries_router)
    app.include_router(users_router)
    app.include_router(customers_router)
    app.include_router(loans_router)
    app.include_router(collections_router)
    app.include_router(reports_router)

    @app.get("/api/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok", "app": settings.APP_NAME}

    return app


app = create_app()

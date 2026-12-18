from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Iterable

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.org import User

security = HTTPBearer(auto_error=False)

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "administrator": {
        "users:manage",
        "plants:manage",
        "assets:write",
        "sensors:write",
        "ingestion:write",
        "models:manage",
        "alerts:manage",
        "alerts:rules",
        "work_orders:create",
        "work_orders:approve",
        "work_orders:assign",
        "work_orders:execute",
        "work_orders:verify",
        "maintenance:manage",
        "parts:manage",
        "settings:manage",
        "reports:read",
        "read",
    },
    "plant_manager": {
        "plants:manage",
        "assets:write",
        "alerts:manage",
        "work_orders:create",
        "work_orders:approve",
        "work_orders:assign",
        "work_orders:verify",
        "maintenance:manage",
        "parts:manage",
        "reports:read",
        "read",
    },
    "reliability_engineer": {
        "assets:write",
        "sensors:write",
        "ingestion:write",
        "models:manage",
        "alerts:manage",
        "alerts:rules",
        "work_orders:create",
        "maintenance:manage",
        "reports:read",
        "read",
    },
    "maintenance_supervisor": {
        "alerts:manage",
        "work_orders:create",
        "work_orders:approve",
        "work_orders:assign",
        "work_orders:execute",
        "work_orders:verify",
        "maintenance:manage",
        "parts:manage",
        "reports:read",
        "read",
    },
    "technician": {
        "alerts:manage",
        "work_orders:execute",
        "parts:consume",
        "reports:read",
        "read",
    },
    "viewer": {
        "reports:read",
        "read",
    },
}


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user: User) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "name": user.name,
        "exp": expire,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session token expired") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token") from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    payload = decode_access_token(credentials.credentials)
    user_id = int(payload.get("sub", 0))
    user = db.query(User).filter(User.id == user_id, User.active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Active user account not found")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload.get("sub", 0))
        return db.query(User).filter(User.id == user_id, User.active.is_(True)).first()
    except HTTPException:
        return None


def user_has_permission(user: User, permission: str) -> bool:
    perms = ROLE_PERMISSIONS.get(user.role, set())
    return permission in perms


def require_roles(allowed_roles: Iterable[str]):
    allowed = set(allowed_roles)

    def _dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' is not authorized for this action",
            )
        return user

    return _dependency


def require_permission(permission: str):
    def _dependency(user: User = Depends(get_current_user)) -> User:
        if not user_has_permission(user, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing required permission: {permission}",
            )
        return user

    return _dependency

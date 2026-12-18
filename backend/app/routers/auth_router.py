from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.auth import (
    ROLE_PERMISSIONS,
    create_access_token,
    get_current_user,
    hash_password,
    require_permission,
    verify_password,
)
from app.database import get_db
from app.models.org import User
from app.services.audit import record_audit

router = APIRouter(tags=["auth"])


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=4)


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: str = Field(default="viewer")
    plant_scope_id: Optional[int] = None


class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    active: Optional[bool] = None
    plant_scope_id: Optional[int] = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=128)


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "plant_scope_id": user.plant_scope_id,
        "active": user.active,
        "permissions": sorted(ROLE_PERMISSIONS.get(user.role, set())),
        "created_at": user.created_at.isoformat(),
    }


@router.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is deactivated.")
    token = create_access_token(user)
    record_audit(db, user_id=user.id, action="login", entity_type="user", entity_id=user.id)
    db.commit()
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.get("/api/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.post("/api/auth/change-password")
def change_password(
    payload: PasswordChange,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    current_user.password_hash = hash_password(payload.new_password)
    record_audit(db, user_id=current_user.id, action="password_changed", entity_type="user", entity_id=current_user.id)
    db.commit()
    return {"message": "Password updated successfully."}


@router.get("/api/users")
def list_users(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("administrator", "plant_manager", "maintenance_supervisor", "reliability_engineer"):
        # Technicians/viewers only receive basic directory for assignment labels
        users = db.query(User).filter(User.active.is_(True)).order_by(User.name.asc()).all()
        return [{"id": u.id, "name": u.name, "role": u.role, "email": u.email} for u in users]
    users = db.query(User).order_by(User.id.asc()).all()
    return [_serialize_user(u) for u in users]


@router.post("/api/users", status_code=201)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(require_permission("users:manage")),
    db: Session = Depends(get_db),
):
    if payload.role not in ROLE_PERMISSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported role '{payload.role}'.")
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email is already registered.")
    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        plant_scope_id=payload.plant_scope_id,
        active=True,
    )
    db.add(user)
    db.flush()
    record_audit(
        db,
        user_id=current_user.id,
        action="user_created",
        entity_type="user",
        entity_id=user.id,
        details={"email": email, "role": payload.role},
    )
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.patch("/api/users/{user_id}")
def update_user(
    user_id: int,
    payload: UserUpdate,
    current_user: User = Depends(require_permission("users:manage")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if payload.role is not None:
        if payload.role not in ROLE_PERMISSIONS:
            raise HTTPException(status_code=400, detail=f"Invalid role '{payload.role}'.")
        user.role = payload.role
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.active is not None:
        user.active = payload.active
    if payload.plant_scope_id is not None:
        user.plant_scope_id = payload.plant_scope_id
    record_audit(db, user_id=current_user.id, action="user_updated", entity_type="user", entity_id=user.id)
    db.commit()
    db.refresh(user)
    return _serialize_user(user)

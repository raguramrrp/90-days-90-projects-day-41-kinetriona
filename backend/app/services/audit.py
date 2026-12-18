from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.admin import AuditLog, Notification


def record_audit(
    db: Session,
    *,
    user_id: int | None,
    action: str,
    entity_type: str,
    entity_id: str | int,
    details: dict | list | None = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id),
        details=details,
    )
    db.add(entry)
    return entry


def notify_users(
    db: Session,
    *,
    user_ids: list[int],
    notification_type: str,
    title: str,
    message: str,
    link: str = "",
) -> None:
    for uid in set(user_ids):
        db.add(
            Notification(
                user_id=uid,
                notification_type=notification_type,
                title=title,
                message=message,
                link=link,
            )
        )

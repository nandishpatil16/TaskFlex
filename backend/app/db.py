"""Dual-mode persistence layer: local JSON store + Firebase Admin Firestore."""

from copy import deepcopy
from datetime import datetime, timezone
import json
from pathlib import Path
import threading
from typing import Any, Optional
import uuid

from app.config import settings


COLLECTIONS = [
    "users",
    "projects",
    "tasks",
    "meetings",
    "reports",
    "notifications",
    "invitations",
    "reminder_logs",
    "direct_messages",
    "activity_logs",
    "directives",
    "leaves",
    "settings",
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


class DataStore:
    """Unified CRUD abstraction backed by local JSON or Google Cloud Firestore."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.firebase_enabled = False
        self._firestore = None
        self._db_path = Path(settings.demo_db_path)
        self._data: dict[str, dict[str, Any]] = {col: {} for col in COLLECTIONS}
        self._init_backend()

    def _init_backend(self) -> None:
        if settings.data_mode.lower() == "firebase":
            try:
                import firebase_admin
                from firebase_admin import credentials, firestore

                if not firebase_admin._apps:
                    if settings.firebase_service_account_path:
                        cred = credentials.Certificate(settings.firebase_service_account_path)
                        firebase_admin.initialize_app(cred)
                    else:
                        firebase_admin.initialize_app()
                self._firestore = firestore.client()
                self.firebase_enabled = True
                return
            except Exception as exc:
                # Fall back gracefully to local JSON mode if Firebase credentials aren't mounted yet
                print(f"[DataStore] Firebase init failed ({exc}); falling back to local mode.")

        self.firebase_enabled = False
        self._load_local()

    def _load_local(self) -> None:
        with self._lock:
            self._db_path.parent.mkdir(parents=True, exist_ok=True)
            if self._db_path.exists():
                try:
                    raw = json.loads(self._db_path.read_text(encoding="utf-8"))
                    for col in COLLECTIONS:
                        self._data[col] = raw.get(col, {})
                except Exception:
                    self._data = {col: {} for col in COLLECTIONS}
            else:
                self._save_local()

    def _save_local(self) -> None:
        import time

        with self._lock:
            self._db_path.parent.mkdir(parents=True, exist_ok=True)
            serialized = json.dumps(self._data, indent=2)
            tmp_path = self._db_path.with_suffix(".tmp")
            tmp_path.write_text(serialized, encoding="utf-8")
            for attempt in range(6):
                try:
                    tmp_path.replace(self._db_path)
                    return
                except PermissionError:
                    if attempt < 5:
                        time.sleep(0.03 * (attempt + 1))
                    else:
                        # Fallback direct write if OneDrive locks rename target
                        self._db_path.write_text(serialized, encoding="utf-8")
                        try:
                            tmp_path.unlink(missing_ok=True)
                        except Exception:
                            pass

    def reset_local(self) -> None:
        with self._lock:
            self._data = {col: {} for col in COLLECTIONS}
            if not self.firebase_enabled:
                self._save_local()

    def list_collection(self, collection: str) -> list[dict[str, Any]]:
        if self.firebase_enabled and self._firestore is not None:
            docs = self._firestore.collection(collection).stream()
            items = []
            for d in docs:
                item = d.to_dict() or {}
                item.setdefault("id", d.id)
                items.append(item)
            return items

        with self._lock:
            return [deepcopy(v) for v in self._data.get(collection, {}).values()]

    def get_doc(self, collection: str, doc_id: str) -> Optional[dict[str, Any]]:
        if self.firebase_enabled and self._firestore is not None:
            snap = self._firestore.collection(collection).document(doc_id).get()
            if not snap.exists:
                return None
            data = snap.to_dict() or {}
            data.setdefault("id", snap.id)
            return data

        with self._lock:
            item = self._data.get(collection, {}).get(doc_id)
            return deepcopy(item) if item is not None else None

    def set_doc(self, collection: str, doc_id: str, data: dict[str, Any]) -> dict[str, Any]:
        payload = deepcopy(data)
        if collection == "users":
            payload.setdefault("uid", doc_id)
        else:
            payload.setdefault("id", doc_id)

        if self.firebase_enabled and self._firestore is not None:
            self._firestore.collection(collection).document(doc_id).set(payload)
            return payload

        with self._lock:
            self._data.setdefault(collection, {})[doc_id] = payload
            self._save_local()
            return deepcopy(payload)

    def update_doc(self, collection: str, doc_id: str, updates: dict[str, Any]) -> Optional[dict[str, Any]]:
        if self.firebase_enabled and self._firestore is not None:
            ref = self._firestore.collection(collection).document(doc_id)
            snap = ref.get()
            if not snap.exists:
                return None
            ref.update(updates)
            updated = ref.get().to_dict() or {}
            updated.setdefault("id", doc_id)
            return updated

        with self._lock:
            existing = self._data.get(collection, {}).get(doc_id)
            if existing is None:
                return None
            existing.update(deepcopy(updates))
            self._save_local()
            return deepcopy(existing)

    def delete_doc(self, collection: str, doc_id: str) -> bool:
        if self.firebase_enabled and self._firestore is not None:
            self._firestore.collection(collection).document(doc_id).delete()
            return True

        with self._lock:
            col = self._data.get(collection, {})
            if doc_id in col:
                del col[doc_id]
                self._save_local()
                return True
            return False

    def create_notification(
        self,
        recipient_id: str,
        notif_type: str,
        title: str,
        message: str,
        link_view: str = "dashboard",
        entity_id: Optional[str] = None,
        priority: str = "normal",
        extra: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        nid = new_id("notif")
        doc = {
            "id": nid,
            "recipientId": recipient_id,
            "type": notif_type,
            "title": title,
            "message": message,
            "linkView": link_view,
            "entityId": entity_id,
            "priority": priority,
            "read": False,
            "readAt": None,
            "createdAt": utc_now_iso(),
        }
        if extra:
            doc.update(extra)
        return self.set_doc("notifications", nid, doc)

    def log_activity(
        self,
        actor_id: str,
        actor_name: str,
        action: str,
        summary: str,
        entity_type: str,
        entity_id: str,
    ) -> dict[str, Any]:
        aid = new_id("act")
        doc = {
            "id": aid,
            "actorId": actor_id,
            "actorName": actor_name,
            "action": action,
            "summary": summary,
            "entityType": entity_type,
            "entityId": entity_id,
            "createdAt": utc_now_iso(),
        }
        return self.set_doc("activity_logs", aid, doc)


store = DataStore()

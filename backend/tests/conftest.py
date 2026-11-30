import os
import tempfile

import pytest

_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["DATABASE_URL"] = f"sqlite:///{_db.name}"
os.environ["AI_PROVIDER"] = "rules"
os.environ["STT_API_KEY"] = ""
os.environ["FRONTEND_DIST"] = "/nonexistent"
os.environ["TTS_PROVIDER"] = "auto"
os.environ["TTS_API_KEY"] = ""
os.environ["RATE_LIMIT_PER_MINUTE"] = "0"  # enabled explicitly in the rate-limit test
os.environ["APP_ENV"] = "development"
os.environ["ADMIN_TOKEN"] = ""
os.environ["ANTHROPIC_API_KEY"] = ""


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        c.post("/api/demo/reset")
        yield c

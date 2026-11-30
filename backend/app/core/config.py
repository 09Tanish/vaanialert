from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # "production" disables unauthenticated demo reset; see ADMIN_TOKEN
    app_env: str = "development"
    # If set, POST /api/demo/reset requires the header X-Admin-Token with this value
    admin_token: str = ""
    # Per-client-IP limit for write/AI endpoints (requests per minute); 0 disables
    rate_limit_per_minute: int = 30
    database_url: str = "sqlite:///./vaanialert.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    log_level: str = "INFO"

    demo_lat: float = 17.0575
    demo_lon: float = 79.2671
    seed_demo_data: bool = True

    ai_provider: str = "rules"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-opus-5-5"

    stt_provider: str = "none"
    stt_base_url: str = "https://api.openai.com/v1"
    stt_api_key: str = ""
    stt_model: str = "whisper-1"

    # auto -> OpenAI-compatible if a key is set, else offline espeak-ng if installed, else browser only
    tts_provider: str = "auto"
    tts_base_url: str = "https://api.openai.com/v1"
    tts_api_key: str = ""
    tts_model: str = "gpt-4o-mini-tts"
    tts_voice: str = "alloy"

    # Directory with the built frontend; served by FastAPI when present (Docker / single-port mode)
    frontend_dist: str = "../frontend/dist"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def stt_enabled(self) -> bool:
        return self.stt_provider == "whisper" and bool(self.stt_api_key)

    @property
    def resolved_tts_provider(self) -> str:
        import shutil

        p = self.tts_provider
        if p in ("openai", "auto") and self.tts_api_key:
            return "openai"
        if p in ("espeak", "auto") and shutil.which("espeak-ng"):
            return "espeak"
        return "none"

    @property
    def tts_enabled(self) -> bool:
        return self.resolved_tts_provider != "none"

    @property
    def demo_reset_open(self) -> bool:
        """Reset without a token is only allowed outside production and when no admin token is set."""
        return not self.admin_token and self.app_env.lower() != "production"

    @property
    def llm_enabled(self) -> bool:
        return self.ai_provider == "anthropic" and bool(self.anthropic_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()

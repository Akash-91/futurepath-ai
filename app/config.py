from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://futurepath:change_me@localhost:5432/futurepath"
    jwt_secret: str = "dev-only-change-me"
    jwt_expire_minutes: int = 30
    frontend_url: str = "http://localhost:3000"
    frontend_origins: str = ""
    backend_url: str = "http://localhost:8000"
    google_redirect_uri: str = ""
    google_frontend_url: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    auth_cookie_name: str = "futurepath_session"
    cookie_secure: bool = False
    resume_storage_path: str = "/app/data/resumes"
    max_resume_size_mb: int = 10
    redis_url: str = "redis://redis:6379/0"
    extractor_version: str = "r1-v1"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    companion_api_key: str = ""
    companion_base_url: str = "https://api.openai.com/v1"
    companion_model: str = "gpt-4o-mini"
    companion_timeout_seconds: int = 45
    companion_max_output_tokens: int = 1200

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()

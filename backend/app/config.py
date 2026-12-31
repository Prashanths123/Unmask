from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    database_url: str = "sqlite:///./unmask.db"
    # Optional. Without these, everything works except the "Ask AI" button.
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""
    text_model: str = "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
    shares_per_ip_per_hour: int = 30
    ai_per_ip_per_hour: int = 30

    @property
    def llm(self) -> bool:
        return bool(self.cloudflare_account_id and self.cloudflare_api_token)

    @property
    def db(self) -> str:
        # Hosts hand out postgres:// links. SQLAlchemy needs the driver named.
        url = self.database_url or "sqlite:///./unmask.db"
        for old in ("postgres://", "postgresql://"):
            if url.startswith(old):
                return "postgresql+psycopg://" + url[len(old):]
        return url


settings = Settings()

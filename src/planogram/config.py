from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PLANOGRAM_", env_file=".env")

    db: str = "sqlite:///planogram.db"
    seed: str = "data/catalogue.csv"
    formats: str = "data/formats.csv"
    log_level: str = "INFO"
    default_load_g: int = 150_000


@lru_cache
def settings() -> Settings:
    return Settings()

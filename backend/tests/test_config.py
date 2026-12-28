from app.core.config import Settings


def test_render_style_urls_get_the_psycopg_driver():
    for given in ("postgres://u:p@host:5432/db", "postgresql://u:p@host:5432/db"):
        assert Settings(database_url=given).database_url == "postgresql+psycopg://u:p@host:5432/db"


def test_other_urls_are_left_alone():
    for url in ("sqlite:///./edupredict.db", "postgresql+psycopg://u:p@h/db"):
        assert Settings(database_url=url).database_url == url
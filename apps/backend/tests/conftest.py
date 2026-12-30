import pytest

from app.db.session import Base, engine
from app.models import auth
from app.models import domain


@pytest.fixture(scope="session", autouse=True)
def create_test_tables():
    Base.metadata.create_all(bind=engine)
    yield

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

_PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SQLALCHEMY_DATABASE_URL = "sqlite:///" + os.path.join(_PROJECT_ROOT, "gramafin.db")

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

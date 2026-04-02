from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import sys ,os
BASE_URL=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(BASE_URL)

from config import Config

engine = create_engine(Config.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def get_db():
	db = SessionLocal()
	try:
		yield db
	except Exception as e:
		raise
	finally:
		db.close()
from sqlalchemy.orm import sessionmaker
from models import User, Base
from sqlalchemy import create_engine
import bcrypt # For password hashing

# 1. Setup the connection
DATABASE_URL = "postgresql://postgres:rehman@localhost:5432/rag_app"
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def register_user(email, password):
	db = SessionLocal()

	try:
		existing_user = db.query(User).filter(User.email == email).first()
		if existing_user:
			return "Error: User email already existed."

		salt = bcrypt.gensalt()
		hashed_pw = bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

		new_user = User(email=email, password_hash=hashed_pw)
		db.add(new_user)
		db.commit()
		db.refresh(new_user)
		return f"User {new_user.email} created successfully!"


	except Exception as e:
		db.rollback()
		return f"An error occurred: {e}"
	finally:
		db.close()


if __name__ == "__main__":
	result = register_user("rehman96@gmail.com" , "Rehman123")
	print(result)

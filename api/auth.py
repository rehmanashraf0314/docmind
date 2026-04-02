from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm   # ← Add this
from sqlalchemy.orm import Session
import bcrypt
import jwt
from datetime import datetime, timedelta
from pydantic import BaseModel
import os, sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(BASE_DIR)

from config import Config
from dbsetup.db_config import get_db
from dbsetup.models import User

router = APIRouter(prefix="/user/auth", tags=["Auth"])

class AuthSchema(BaseModel):
    email: str
    password: str

@router.post("/signup")
async def signup(data: AuthSchema, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(status_code=400, detail="Email exists")
    hashed = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
    new_user = User(email=data.email, password_hash=hashed)
    db.add(new_user)
    db.commit()
    return {"message": "Success"}

@router.post("/login")
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),  # ✅ Form data, not JSON
    db: Session = Depends(get_db)
):
    # OAuth2 spec uses "username" field — map it to your "email" column
    user = db.query(User).filter(User.email == form_data.username).first()
    
    if not user or not bcrypt.checkpw(
        form_data.password.encode(), 
        user.password_hash.encode()
    ):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = jwt.encode(
        {
            "sub": str(user.id),
            "exp": datetime.utcnow() + timedelta(hours=24)
        },
        Config.SECRET_KEY,
        algorithm=Config.ALGORITHEM
    )
    # ✅ Must return exactly these two keys for OAuth2 compliance
    return {"access_token": token, "token_type": "bearer"}
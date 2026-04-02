from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
import jwt
import os ,sys
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(BASE_DIR)
from config import Config

# This tells FastAPI to look for the "Authorization: Bearer <TOKEN>" header
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/user/auth/login")

async def get_current_user(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        # Decode the token
        payload = jwt.decode(token, Config.SECRET_KEY, algorithms=[Config.ALGORITHEM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
        return user_id # This returns the UUID of your user from Postgres
    except jwt.PyJWTError:
        raise credentials_exception
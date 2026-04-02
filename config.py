import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    API_KEY = os.getenv("GOOGLE_API_KEY")
    DEBUG = os.getenv("DEBUG") == "True"
    PORT = os.getenv("PORT")
    OPENROUTER_API_KEY=os.getenv("OPENROUTER_API_KEY")
    DATABASE_URL=os.getenv("DATABASE_URL")
    ALGORITHEM :str = "HS256"
    SECRET_KEY=os.getenv("SECRET_KEY")
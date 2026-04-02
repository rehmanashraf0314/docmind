
from fastapi import FastAPI, HTTPException , File , UploadFile , Form ,Depends
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from google import genai
from google.genai import types
from pydantic import BaseModel
import os 
import shutil

from config import Config
from dependencies.prepare_pdf import prepare_pdf_fun
from dependencies.prepare_prompt import prepare_prompt_fun
from api.auth import router as auth_router
from api.security import get_current_user
from dbsetup.models import ChatSession , Message
from sqlalchemy.orm import Session
from dbsetup.db_config import get_db
UPLOAD_DIR = "uploads_pdf"
os.makedirs(UPLOAD_DIR, exist_ok=True)

chat_histories = {}
class PromptRequest(BaseModel):
    prompt: str
    session_id : str


client = genai.Client(api_key=Config.API_KEY)

app=FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # Vite's default port
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router , prefix="/api/v1")

@app.get('/')
async def read_root():
    return {"message": "Welcome to the Gemini API Caller."}



@app.post("/api/chat")
async def chat_endpoints(
    request: PromptRequest,
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    prompt = request.prompt
    session_id = request.session_id

    # Verify ownership
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == user_id
    ).first()
    if not session:
        raise HTTPException(status_code=403, detail="Session not found or access denied")

    try:
        #  Load history from DB instead of in-memory dict
        past_messages = db.query(Message).filter(
            Message.chat_id == session_id
        ).order_by(Message.created_at).all()

        # Convert DB rows into Gemini's expected history format
        gemini_history = [
            {
            "role": "model" if msg.role == "assistant" else "user",
            "parts": [{"text": msg.content}]
            }
            for msg in past_messages
        ]

        # Keep last 10 messages to stay within context limits
        if len(gemini_history) > 10:
            gemini_history = gemini_history[-10:]

        pdf_prompt, error = prepare_prompt_fun(prompt, session_id)
        actual_prompt_to_send = prompt if error else pdf_prompt

        chat = client.aio.chats.create(
            model='gemini-2.5-flash',
            history=gemini_history,  #  From DB, not memory
            config=types.GenerateContentConfig(
                system_instruction="You are a helpful assistant. Use the provided PDF context to answer. If vulgar, say: 'I cannot answer beyond this.'",
                temperature=0.5,
                max_output_tokens=5000
            )
        )

        response = await chat.send_message(actual_prompt_to_send)

        # Save both messages to DB
        db.add(Message(chat_id=session_id, role="user",      content=prompt))
        db.add(Message(chat_id=session_id, role="assistant", content=response.text))
        db.commit()

        return {"response": response.text}

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/chat/{session_id}/messages")
async def get_chat_history(
    session_id: str,
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # 1. Verify this session belongs to the user
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == user_id
    ).first()
    if not session:
        raise HTTPException(status_code=403, detail="Session not found or access denied")

    # 2. Load all messages in order
    messages = db.query(Message).filter(
        Message.chat_id == session_id
    ).order_by(Message.created_at).all()

    # 3. Return everything frontend needs to rebuild the chat window
    return {
        "session_id": session_id,
        "title": session.title,
        "pdf_name": session.pdf_name,   # ← show "chatting about X.pdf"
        "messages": [
            {
                "role": msg.role,       # "user" or "assistant"
                "content": msg.content,
                "created_at": msg.created_at
            }
            for msg in messages
        ]
    }

@app.get("/api/chat/sessions")
async def get_all_sessions(
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    sessions = db.query(ChatSession).filter(
        ChatSession.user_id == user_id
    ).order_by(ChatSession.created_at.desc()).all()  # newest first

    return [
        {
            "session_id": str(s.id),
            "title": s.title,
            "pdf_name": s.pdf_name,
            "created_at": s.created_at
        }
        for s in sessions
    ]


@app.post("/api/upload")
async def upload_files(
    file: UploadFile = File(...), 
    user_id: str = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # 1. Validation
    if not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed.")

    try:
        # 2. CREATE DB RECORD FIRST
        # This generates our high-quality UUID
        new_session = ChatSession(
            user_id=user_id,
            title=file.filename,  # Placeholder title
            pdf_name=file.filename,
            pdf_path="PENDING"    # We update this in a second
        )
        db.add(new_session)
        db.commit()
        db.refresh(new_session)
        
        # This is our "Boss" ID
        safe_session_id = str(new_session.id)

        # 3. DEFINE PATHS USING THE NEW UUID
        file_extension = os.path.splitext(file.filename)[1]
        new_filename = f"{safe_session_id}{file_extension}"
        file_path = os.path.join(UPLOAD_DIR, new_filename)

        # 4. SAVE FILE TO DISK
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        # 5. UPDATE DB WITH FINAL PATH
        new_session.pdf_path = file_path
        db.commit()

        # 6. PROCESS VECTORS USING THE CLEAN UUID
        # We pass safe_session_id so FAISS index name matches the DB ID
        result=  prepare_pdf_fun(file_path, safe_session_id)
        
        return {
            "message": "File uploaded and processed successfully",
            "filename": file.filename,
            "status": result,
            "session_id": safe_session_id  # Return this so Frontend can use it for Chat
        }

    except Exception as e:
        db.rollback()
        # Clean up file if it was partially created but DB failed
        if 'file_path' in locals() and os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")


PORT = Config.PORT
if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=PORT)









# from fastapi import FastAPI, HTTPException, File, UploadFile, Form
# import uvicorn
# from openai import AsyncOpenAI # Use OpenAI client for OpenRouter
# from pydantic import BaseModel
# import os
# import shutil

# from config import Config
# from dependencies.prepare_pdf import prepare_pdf_fun
# from dependencies.prepare_prompt import prepare_prompt_fun

# # --- CONFIGURATION ---
# UPLOAD_DIR = "uploads_pdf"
# os.makedirs(UPLOAD_DIR, exist_ok=True)

# # Initialize OpenRouter Client
# # In your Config, make sure you have OPENROUTER_API_KEY
# client = AsyncOpenAI(
#     base_url="https://openrouter.ai/api/v1",
#     api_key=Config.OPENROUTER_API_KEY,
#     default_headers={
#         "HTTP-Referer": "http://localhost",  # or your actual site URL
#         "X-Title": "My App",
#     }
# )

# app = FastAPI()
# chat_histories = {}

# class PromptRequest(BaseModel):
#     prompt: str
#     session_id: str

# @app.get('/')
# async def read_root():
#     return {"message": "Welcome to the OpenRouter-Gemini API."}

# @app.post("/api/chat")
# async def chat_endpoints(request: PromptRequest):
#     session_id = request.session_id

#     if session_id not in chat_histories:
#         chat_histories[session_id] = []

#     try:
#         # 1. Get the PDF context
#         pdf_prompt, error = prepare_prompt_fun(request.prompt, session_id)

#         # Decide which prompt to send
#         if error:
#             actual_content = request.prompt
#         else:
#             actual_content = pdf_prompt

#         # 2. Add User message to history
#         chat_histories[session_id].append({"role": "user", "content": actual_content})

#         # 3. Call OpenRouter (Using Gemini 2.0 Flash)
#         # Note: OpenRouter uses 'messages' instead of 'send_message'
#         response = await client.chat.completions.create(
#             model="google/gemma-3-27b-it:free",
#             messages=[
#                 {"role": "user", "content": "You are a helpful assistant. Use PDF context if provided. Acknowledge this and wait for my question."},
#                 {"role": "assistant", "content": "Understood! I'm ready to help. Please go ahead with your question."},

#                 *chat_histories[session_id]
#             ],
#             temperature=0.5,
#             max_tokens=1000
#         )

        
#         ai_response = response.choices[0].message.content


#         # 4. Update History and keep it short (last 10 messages)
#         chat_histories[session_id].append({"role": "assistant", "content": ai_response})
#         if len(chat_histories[session_id]) > 10:
#             chat_histories[session_id] = chat_histories[session_id][-10:]

#         return {"response": ai_response}

#     except Exception as e:
#         raise HTTPException(status_code=500, detail=str(e))

# @app.post("/api/upload")
# async def upload_files(file: UploadFile = File(...), session_id: str = Form(...)):
#     if not file.filename.endswith('.pdf'):
#         raise HTTPException(status_code=400, detail="Only PDF files are allowed.")

#     file_path = os.path.join(UPLOAD_DIR, f"{session_id}_{file.filename}")

#     try:
#         with open(file_path, "wb") as buffer:
#             shutil.copyfileobj(file.file, buffer)

#         # Still use your existing function to make FAISS index
#         result = prepare_pdf_fun(file_path, session_id)

#         return {
#             "message": "File processed successfully",
#             "status": result,
#             "session_ID": session_id
#         }
#     except Exception as e:
#         raise HTTPException(status_code=500, detail=f"Error: {str(e)}")
#     finally:
#         if os.path.exists(file_path):
#             os.remove(file_path)

# PORT = Config.PORT
# if __name__ == "__main__":
#     uvicorn.run(app, host="0.0.0.0", port=PORT)

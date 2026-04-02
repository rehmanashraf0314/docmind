from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import PyPDFLoader
import faiss, pickle, numpy as np , os
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_community.vectorstores import FAISS # Add this

import sys
import os
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from config import Config
os.environ["GOOGLE_API_KEY"] = Config.API_KEY

embeddings = GoogleGenerativeAIEmbeddings(
    model="models/gemini-embedding-001"
)

splitter = RecursiveCharacterTextSplitter(chunk_size=500 , chunk_overlap=50)

def prepare_pdf_fun(pdf_path: str, session_id: str):
    loader = PyPDFLoader(pdf_path)
    pages = loader.load()
    docs = splitter.split_documents(pages)
    chunks = [d.page_content for d in docs]

    # 1. Define the parent directory and the specific index path
    # Using absolute paths is safer than '../'
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    parent_folder = os.path.join(base_dir, "pdf_indexes")
    index_path = os.path.join(parent_folder, f"faiss_index_{session_id}")

    # 2. IMPORTANT: Create the parent folder if it doesn't exist
    if not os.path.exists(parent_folder):
        os.makedirs(parent_folder)

    # 3. Generate and Save
    vector_store = FAISS.from_texts(chunks, embeddings)
    vector_store.save_local(index_path)

    return f"Vector store created and stored locally at {index_path}"



if __name__ == "__main__":

	response = prepare_pdf_fun("/home/rehman/Documents/system.pdf")
	print(response)

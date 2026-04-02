import sys
import os
from langchain_community.vectorstores import FAISS
from langchain_google_genai import GoogleGenerativeAIEmbeddings

# The root directory where all your session folders live
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Import config (ensure sys.path includes the root to find it)
sys.path.append(BASE_DIR)
from config import Config

os.environ["GOOGLE_API_KEY"] = Config.API_KEY
embeddings = GoogleGenerativeAIEmbeddings(model="models/gemini-embedding-001")
PDF_INDEX_DIR = os.path.join(BASE_DIR, "pdf_indexes")

def prepare_prompt_fun(user_prompt: str, session_id: str):
    user_index_path = os.path.join(PDF_INDEX_DIR, f"faiss_index_{session_id}")

    if not os.path.exists(user_index_path):
        return None, "No PDF found for this session. Please upload a PDF first."

    try:
        # Load the FAISS index
        vector_store = FAISS.load_local(
            user_index_path,
            embeddings,
            allow_dangerous_deserialization=True
        )
        
        # Search for top 3 relevant chunks
        relevant_docs = vector_store.similarity_search(user_prompt, k=3)
        context_block = "\n\n".join([d.page_content for d in relevant_docs])

        # Create final prompt
        final_prompt = f"""Use the following pieces of retrieved context from a PDF 
        to answer the user's question. If the answer is not in the context, say you don't know.
        
        Context:
        {context_block}
        
        User Question: {user_prompt}
        
        Answer:
        """
        return final_prompt, None

    except Exception as e:
        return None, f"Error loading index: {str(e)}"

if __name__ == "__main__":
    # Test with a known session ID (Ensure folder 'pdf_indexes/faiss_index_96' exists)
    prompt, error = prepare_prompt_fun("What is the main topic?", "96")
    if error:
        print(f"Error: {error}")
    else:
        print("Generated Prompt:\n", prompt)

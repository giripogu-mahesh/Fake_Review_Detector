from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import os
import pickle
import numpy as np
from scipy.sparse import hstack
import re
from textblob import TextBlob

router = APIRouter()

def load_pickle_file(file_path: str):
    """Utility function to load a pickle file."""
    try:
        with open(file_path, "rb") as file:
            return pickle.load(file)  # Warning: Ensure the file is from a trusted source!
    except FileNotFoundError:
        raise HTTPException(status_code=500, detail=f"File not found: {file_path}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error loading file {file_path}: {str(e)}")

# Load the LightGBM model, TF-IDF vectorizer, and Numeric Scaler
base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
model_path = os.path.join(base_dir, "models", "lightgbm_model1.pkl")
vectorizer_path = os.path.join(base_dir, "models", "tfidf_vectorizer.pkl")
scaler_path = os.path.join(base_dir, "models", "scaler.pkl")

model = load_pickle_file(model_path)
tfidf_vectorizer = load_pickle_file(vectorizer_path)
scaler = load_pickle_file(scaler_path)

class ReviewData(BaseModel):
    review_text: str
    rating: int
    helpful_vote: int
    verified_purchase: int

def clean_text(text: str):
    text = text.lower()
    text = re.sub(r'[^a-z0-9\s]', '', text)
    return text

@router.post("/predict")
def predict_review(data: ReviewData):
    try:
        cleaned_review = clean_text(data.review_text)

        # Convert review text to TF-IDF features
        review_len = len(cleaned_review.split())
        sentiment_score = TextBlob(cleaned_review).sentiment.polarity
        text_vector = tfidf_vectorizer.transform([cleaned_review])

        # Metadata features matching: ["rating", "helpful_vote", "verified_purchase", "review_len", "sentiment_score"]
        # Explicitly ensure types match what pandas would use for standard scaling
        raw_meta_features = np.array([[
            float(data.rating),
            float(data.helpful_vote),
            float(int(data.verified_purchase)),
            float(review_len),
            float(sentiment_score)
        ]])
        
        # Scale metadata features properly
        scaled_meta_features = scaler.transform(raw_meta_features)

        # Combine text features and metadata
        combined_features = hstack([text_vector, scaled_meta_features])

        # Convert to csr_matrix and float32 explicitly to silence the LightGBM UserWarning
        combined_features = combined_features.tocsr().astype('float32')

        # Model prediction
        prediction = model.predict(combined_features)[0]

        result = "Fake Review" if prediction == 1 else "Real Review"

        return {
            "prediction": result,
            "raw_prediction": int(prediction)
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
import pickle
import sys

try:
    with open('fastapi-backend/app/models/lightgbm_model1.pkl', 'rb') as f:
        model = pickle.load(f)
    with open('fastapi-backend/app/models/tfidf_vectorizer.pkl', 'rb') as f:
        vec = pickle.load(f)
        
    print(f"Model type: {type(model)}")
    if hasattr(model, 'n_features_in_'):
        print(f"Model expected features: {model.n_features_in_}")
    elif hasattr(model, 'booster_') and hasattr(model.booster_, 'num_feature'):
        print(f"Model expected features: {model.booster_.num_feature()}")
        
    print(f"Vectorizer vocabulary size: {len(vec.vocabulary_)}")
    print(f"Total Prediction Features sent to model = {len(vec.vocabulary_) + 5} (Vocab + 5 Meta features)")
except Exception as e:
    print(f"Error: {e}")

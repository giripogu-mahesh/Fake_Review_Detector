import pandas as pd
import numpy as np
import pickle
from sklearn.preprocessing import StandardScaler

# Load data
df = pd.read_csv("fake_review_dataset.csv", engine="python")

# We only need the numeric columns that the scaler was fit on
# From notebook: num = df[["rating", "helpful_vote", "verified_purchase", "review_len", "sentiment_score"]].values
# But first, we need review_len and sentiment_score

from textblob import TextBlob
import re

def clean_text(text):
    text = str(text).lower()
    text = re.sub(r'[^a-z0-9\s]', '', text)
    return text

df["review_text"] = df["title"].fillna('') + " " + df["text"].fillna('')
df["review_text"] = df["review_text"].apply(clean_text)

df['review_len'] = df['review_text'].apply(lambda x: len(x.split()))
df['sentiment_score'] = df['review_text'].apply(lambda x: TextBlob(x).sentiment.polarity)

num = df[["rating", "helpful_vote", "verified_purchase", "review_len", "sentiment_score"]].values

# Fit scaler
scaler = StandardScaler()
scaler.fit(num)

# Save scaler
with open("fastapi-backend/app/models/scaler.pkl", "wb") as f:
    pickle.dump(scaler, f)

print("Scaler successfully created and saved to models/scaler.pkl")

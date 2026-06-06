"""
Relabel the fake_review_dataset.csv with smarter, multi-signal labeling logic,
then retrain the LightGBM model and save all artifacts.

A review is labeled FAKE (1) if it meets 2 or more of these suspicious signals:
  1. NOT a verified purchase
  2. Very short text (≤ 3 words)
  3. Extreme rating (1 or 5) AND text ≤ 10 words AND unverified
  4. 0 helpful votes AND unverified purchase
  5. Generic/repetitive text pattern (e.g., single word repeated)

A verified purchase review is labeled FAKE only if it meets at least 2 of:
  - Extremely short text (≤ 2 words)
  - Generic/spammy text pattern detected
"""

import pandas as pd
import numpy as np
import re
import os
import pickle
from textblob import TextBlob
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from scipy.sparse import hstack, csr_matrix
import lightgbm as lgb


# ─── Step 1: Load and Relabel ────────────────────────────────────────────────

print("=" * 60)
print("STEP 1: Loading and relabeling dataset")
print("=" * 60)

df = pd.read_csv("fake_review_dataset.csv")
print(f"Original dataset shape: {df.shape}")
print(f"Original label distribution:\n{df['label'].value_counts()}\n")

# Combine title + text as the notebook does
df["review_text"] = df["title"].fillna("") + " " + df["text"].fillna("")
df["review_text"] = df["review_text"].str.strip()

# Convert verified_purchase to int
df["verified_purchase"] = df["verified_purchase"].map({"TRUE": 1, "FALSE": 0, True: 1, False: 0}).fillna(0).astype(int)

# Compute features needed for labeling
df["word_count"] = df["review_text"].apply(lambda x: len(str(x).split()))
df["unique_word_ratio"] = df["review_text"].apply(
    lambda x: len(set(str(x).lower().split())) / max(len(str(x).split()), 1)
)


def is_generic_text(text):
    """Detect obviously generic/spammy text patterns."""
    text = str(text).lower().strip()
    words = text.split()
    if len(words) == 0:
        return True
    # Single word repeated (e.g., "good good good")
    if len(set(words)) == 1 and len(words) > 1:
        return True
    # Just dots, symbols, or gibberish
    if re.match(r'^[^a-z]*$', text):
        return True
    return False


def compute_new_label(row):
    """
    Multi-signal labeling:
    - Unverified reviews: need 2+ signals to be fake
    - Verified reviews: need strong evidence to be fake
    """
    signals = 0

    is_verified = row["verified_purchase"] == 1
    wc = row["word_count"]
    rating = row["rating"]
    helpful = row["helpful_vote"]
    generic = is_generic_text(row["review_text"])

    if is_verified:
        # Verified purchase reviews — very high bar for "fake"
        if wc <= 2:
            signals += 1
        if generic:
            signals += 1
        if wc == 0:
            signals += 2  # empty review is definitely suspicious
        # Need 2+ signals for verified to be fake
        return 1 if signals >= 2 else 0
    else:
        # Unverified reviews — moderate bar for "fake"
        if wc <= 3:
            signals += 1
        if helpful == 0:
            signals += 1
        if (rating == 1 or rating == 5) and wc <= 10:
            signals += 1
        if generic:
            signals += 1
        if wc == 0:
            signals += 2
        # Need 2+ signals for unverified to be fake
        return 1 if signals >= 2 else 0


df["label"] = df.apply(compute_new_label, axis=1)

print(f"NEW label distribution:\n{df['label'].value_counts()}")
print(f"\nCross-tab (verified_purchase vs new label):")
print(pd.crosstab(df["verified_purchase"], df["label"], margins=True))

# Save the relabeled dataset
df.to_csv("fake_review_dataset_fixed.csv", index=False)
print("\n✅ Saved relabeled dataset to fake_review_dataset_fixed.csv")


# ─── Step 2: Prepare Features (same pipeline as notebook) ────────────────────

print("\n" + "=" * 60)
print("STEP 2: Preparing features for training")
print("=" * 60)

# Clean text
def clean_text(text):
    text = str(text).lower()
    text = re.sub(r"http\S+", "", text)
    text = re.sub(r"[^a-zA-Z\s]", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()

df = df.dropna(subset=["review_text"])
df = df[df["review_text"].str.strip() != ""]
df = df.reset_index(drop=True)

# Feature engineering (same as notebook)
df["review_len"] = df["review_text"].apply(lambda x: len(x.split()))
df["sentiment_score"] = df["review_text"].apply(lambda x: TextBlob(x).sentiment.polarity)
df["review_text"] = df["review_text"].apply(clean_text)

text = df["review_text"]
num = df[["rating", "helpful_vote", "verified_purchase", "review_len", "sentiment_score"]].values
y = df["label"]

print(f"Total samples: {len(df)}")
print(f"Features: rating, helpful_vote, verified_purchase, review_len, sentiment_score + TF-IDF text")

# Split
X_train_text, X_test_text, X_train_num, X_test_num, y_train, y_test = train_test_split(
    text, num, y, test_size=0.2, random_state=42
)

# TF-IDF
tfidf = TfidfVectorizer(max_features=5000)
X_train_text_vec = tfidf.fit_transform(X_train_text)
X_test_text_vec = tfidf.transform(X_test_text)

# Scale numeric
scaler = StandardScaler()
X_train_num_scaled = scaler.fit_transform(X_train_num)
X_test_num_scaled = scaler.transform(X_test_num)

# Combine
X_train = hstack([X_train_text_vec, csr_matrix(X_train_num_scaled)])
X_test = hstack([X_test_text_vec, csr_matrix(X_test_num_scaled)])


# ─── Step 3: Train LightGBM ─────────────────────────────────────────────────

print("\n" + "=" * 60)
print("STEP 3: Training LightGBM model")
print("=" * 60)

model = lgb.LGBMClassifier(
    n_estimators=300,
    learning_rate=0.1,
    max_depth=7,
    num_leaves=31,
    random_state=42,
    verbose=-1
)
model.fit(X_train, y_train)

y_pred = model.predict(X_test)
accuracy = accuracy_score(y_test, y_pred)

print(f"\n✅ Model Accuracy: {accuracy:.4f}")
print(f"\nClassification Report:\n{classification_report(y_test, y_pred, target_names=['Real', 'Fake'])}")
print(f"Confusion Matrix:\n{confusion_matrix(y_test, y_pred)}")


# ─── Step 4: Test with the user's example review ────────────────────────────

print("\n" + "=" * 60)
print("STEP 4: Testing with example review")
print("=" * 60)

test_review = "Good quality bat Lightweight and comfortable grip"
test_cleaned = clean_text(test_review)
test_text_vec = tfidf.transform([test_cleaned])
test_review_len = len(test_cleaned.split())
test_sentiment = TextBlob(test_cleaned).sentiment.polarity
test_meta = np.array([[5.0, 0.0, 1.0, float(test_review_len), float(test_sentiment)]])
test_meta_scaled = scaler.transform(test_meta)
test_combined = hstack([test_text_vec, csr_matrix(test_meta_scaled)])

pred = model.predict(test_combined)[0]
print(f"Review: '{test_review}'")
print(f"Rating: 5, Verified: Yes, Helpful: 0")
print(f"Prediction: {'FAKE ❌' if pred == 1 else 'REAL ✅'}")


# ─── Step 5: Save model artifacts ───────────────────────────────────────────

print("\n" + "=" * 60)
print("STEP 5: Saving model artifacts")
print("=" * 60)

models_dir = os.path.join("fastapi-backend", "app", "models")
os.makedirs(models_dir, exist_ok=True)

with open(os.path.join(models_dir, "lightgbm_model1.pkl"), "wb") as f:
    pickle.dump(model, f)
    print(f"✅ Saved lightgbm_model1.pkl")

with open(os.path.join(models_dir, "tfidf_vectorizer.pkl"), "wb") as f:
    pickle.dump(tfidf, f)
    print(f"✅ Saved tfidf_vectorizer.pkl")

with open(os.path.join(models_dir, "scaler.pkl"), "wb") as f:
    pickle.dump(scaler, f)
    print(f"✅ Saved scaler.pkl")


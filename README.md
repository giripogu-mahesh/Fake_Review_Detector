# Fake Review Detector | Chrome extension and FastAPI

This extension highlights Amazon reviews using predictions from a local LightGBM classifier. The [manifest](src/manifest.json) targets Amazon India and Amazon US. A label is a model estimate, not proof of deception.

## How a review becomes a prediction

1. The [content script](src/content.js) extracts the review text, rating, helpful votes and verified purchase indicator.
2. The [prediction route](fastapi-backend/app/routes/predict.py) cleans the text and computes TF-IDF features, word count and TextBlob sentiment polarity.
3. The backend combines the text vector with scaled numeric features, runs LightGBM and returns a label to the extension.

## Run locally

### 1. Clone and install

```bash
git clone https://github.com/giripogu-mahesh/Fake_Review_Detector.git
cd Fake_Review_Detector/fastapi-backend
python -m venv .venv
```

Activate the environment with `.venv\\Scripts\\Activate.ps1` in Windows PowerShell or `source .venv/bin/activate` on macOS or Linux.

```bash
python -m pip install -r requirements.txt
```

### 2. Check the artifacts and start the API

The backend loads three files at startup from `fastapi-backend/app/models/`: `lightgbm_model1.pkl`, `tfidf_vectorizer.pkl` and `scaler.pkl`. Use matching artifacts from a trusted training run. Pickle files can execute code when loaded.

From `fastapi-backend/` run:

```bash
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open [the API docs](http://127.0.0.1:8000/docs), select **POST /predict** and try this example:

```json
{
  "review_text": "The cable worked with my laptop but was shorter than expected.",
  "rating": 3,
  "helpful_vote": 2,
  "verified_purchase": 1
}
```

The response contains `prediction` and `raw_prediction`. The route maps 1 to **Fake Review** and 0 to **Real Review**. The integer is a class label, not a probability.

### 3. Load the extension

1. In Chrome, open `chrome://extensions/` and enable **Developer mode**.
2. Select **Load unpacked** and choose **Fake_Review_Detector/src**, the folder containing `manifest.json`.
3. Open or reload an Amazon product page with visible reviews and use the extension popup. Keep the local API running.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| API fails during startup | Verify all three file names and the directory above. |
| API responds but no reviews appear | Reload the product tab and check whether the page layout matches the content script selectors. |
| Predictions appear sensitive to purchase status | Repeat the API example with only `verified_purchase` changed. A changed label shows sensitivity for that example alone. |

## Contributing

Contributions are welcome! Please open an issue or submit a pull request for any improvements or bug fixes.

## License

This project is licensed under the MIT License. See the LICENSE file for details.
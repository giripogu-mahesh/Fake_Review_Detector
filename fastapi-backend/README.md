# Fake Review Detection FastAPI Backend

This directory contains the FastAPI backend for the Fake Review Detection Chrome extension. The backend is responsible for processing review data sent from the Chrome extension and returning predictions based on a trained LightGBM model.

## Project Structure

- **app/**: Contains the main application code.
  - **main.py**: Entry point for the FastAPI application.
  - **models/**: Contains the trained LightGBM model.
  - **routes/**: Defines the API endpoints.
    - **predict.py**: Endpoint for receiving review data and returning predictions.
  - **utils/**: Contains utility functions for preprocessing data.
    - **preprocessing.py**: Functions for text preprocessing and feature extraction.

- **requirements.txt**: Lists the required Python packages for the backend.

## Installation

1. Clone the repository:
   ```
   git clone <repository-url>
   cd fake-review-detection-extension/fastapi-backend
   ```

2. Create a virtual environment:
   ```
   python -m venv venv
   source venv/bin/activate  # On Windows use `venv\Scripts\activate`
   ```

3. Install the required packages:
   ```
   pip install -r requirements.txt
   ```

## Running the Backend

To run the FastAPI application, execute the following command:
```
uvicorn app.main:app --reload
```

The API will be available at `http://127.0.0.1:8000`.

## API Usage

The main API endpoint for predictions is:
```
POST /predict
```

### Request Body

The request should contain JSON data with the following fields:
- `review_text`: The text of the review.
- `rating`: The rating given in the review.
- `helpful_vote`: The number of helpful votes.
- `verified_purchase`: A binary indicator (0 or 1) of whether the purchase is verified.

### Response

The response will contain the prediction result indicating whether the review is likely to be fake or genuine.

## License

This project is licensed under the MIT License. See the LICENSE file for more details.
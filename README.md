# Fake Review Detection Chrome Extension

This project is a Chrome extension designed to detect fake reviews using a trained LightGBM model hosted on a FastAPI backend. The extension extracts review data from e-commerce pages and sends it to the backend for analysis.

## Features

- Extracts review text, ratings, helpful votes, and verified purchase status from e-commerce websites.
- Sends extracted data to a FastAPI backend for prediction.
- Displays prediction results in a user-friendly popup interface.

## Installation

1. Clone the repository:
   ```
   git clone <repository-url>
   ```

2. Navigate to the extension directory:
   ```
   cd fake-review-detection-extension
   ```

3. Load the extension in Chrome:
   - Open Chrome and go to `chrome://extensions/`.
   - Enable "Developer mode".
   - Click "Load unpacked" and select the `fake-review-detection-extension` directory.

4. Set up the FastAPI backend:
   - Navigate to the `fastapi-backend` directory:
     ```
     cd fastapi-backend
     ```
   - Install the required dependencies:
     ```
     pip install -r requirements.txt
     ```
   - Run the FastAPI application:
     ```
     uvicorn app.main:app --reload
     ```

## Usage

- Click on the extension icon in the Chrome toolbar to open the popup.
- The extension will automatically extract reviews from the current page and send them to the backend for analysis.
- View the results displayed in the popup.

## Contributing

Contributions are welcome! Please open an issue or submit a pull request for any improvements or bug fixes.

## License

This project is licensed under the MIT License. See the LICENSE file for details.
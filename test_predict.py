import requests
import json

url = "http://127.0.0.1:8000/predict"

text = """I recently purchased the iPhone 17 Pro from Amazon, and the overall experience was excellent. 
The product arrived in perfect condition and performs exactly as expected. The build quality, performance, and camera are all top-notch, and everything was properly sealed and brand new. 
Delivery was prompt and smooth. Since this wasn't an open-box delivery, I appreciated that the delivery associate reassured me that if anything turned out to be wrong, support would be available. That added an extra layer of confidence while accepting the package. 
I also managed to get a very good deal using coupons along with cashback through the ICICI Amazon credit card, which made the purchase even more worthwhile. 
Overall, a smooth buying experience and completely satisfied with the purchase. Highly recommended."""

def test_payload(payload):
    try:
        r = requests.post(url, json=payload)
        print(payload, "->", r.json())
    except Exception as e:
        print("Error:", e)

# Test 1: baseline
test_payload({
    "review_text": text,
    "rating": 5,
    "helpful_vote": 7,
    "verified_purchase": 1
})

# Test 2: no helpful votes (maybe helpful vote not found?)
test_payload({
    "review_text": text,
    "rating": 5,
    "helpful_vote": 0,
    "verified_purchase": 1
})

# Test 3: rating = 0 or different
test_payload({
    "review_text": text,
    "rating": 0,
    "helpful_vote": 7,
    "verified_purchase": 1
})

# Test 4: verified_purchase = 0
test_payload({
    "review_text": text,
    "rating": 5,
    "helpful_vote": 7,
    "verified_purchase": 0
})

# Test 5: maybe newlines are removed in text?
test_payload({
    "review_text": text.replace('\n', ' '),
    "rating": 5,
    "helpful_vote": 7,
    "verified_purchase": 1
})

# Test 6: rating string logic (in content.js, match(/(\d+...)/) -> if it matches "5.0 out of...", what if innerText is empty?)
test_payload({
    "review_text": text,
    "rating": 5, # wait, if rating element is not found, rating defaults to 5.
    "helpful_vote": 7,
    "verified_purchase": 1
})

# Test 7: rating = 1
test_payload({
    "review_text": text,
    "rating": 1,
    "helpful_vote": 7,
    "verified_purchase": 1
})

# Test 8: rating = 1, VP = 0
test_payload({
    "review_text": text,
    "rating": 1,
    "helpful_vote": 7,
    "verified_purchase": 0
})

console.log("Fake Review Extension Loaded");
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {

    if (request.action === "analyze_reviews") {

        // Get all Amazon reviews containers using multiple fallback selectors
        let reviews = Array.from(document.querySelectorAll('[data-hook="review"], [id^="customer_review-"], .review, .a-section.review, .cr-review-card'));
        
        console.log("Found review elements matching selectors:", reviews.length);
        
        if (reviews.length === 0) {
            console.log("Standard selectors returned 0. Trying heuristic fallback...");
            let candidateReviews = new Set();
            let starElements = document.querySelectorAll('.a-icon-star, .a-star-svg, [data-hook*="star-rating"], .review-rating, .a-icon-star-small');
            
            starElements.forEach(star => {
                if (star.closest('#averageCustomerReviews') || star.closest('.reviews-medley-header') || star.closest('.rating-summary')) {
                    return;
                }
                
                let current = star.parentElement;
                let depth = 0;
                while (current && depth < 6) {
                    if (current.tagName === 'DIV' || current.tagName === 'LI') {
                        let body = current.querySelector('[data-hook="review-body"], .review-text-content, .review-text, .review-body, .a-size-base.review-text');
                        if (body && body.innerText.trim().length > 10) {
                            candidateReviews.add(current);
                            break;
                        }
                    }
                    current = current.parentElement;
                    depth++;
                }
            });
            
            if (candidateReviews.size > 0) {
                reviews = Array.from(candidateReviews);
                console.log("Heuristic fallback found reviews:", reviews.length);
            }
        }
        
        if (reviews.length === 0) {
            let allDivs = document.querySelectorAll('div').length;
            let classReviewCount = 0;
            let idReviewCount = 0;
            
            document.querySelectorAll('*').forEach(el => {
                if (el.className && typeof el.className === 'string' && el.className.toLowerCase().includes('review')) {
                    classReviewCount++;
                }
                if (el.id && typeof el.id === 'string' && el.id.toLowerCase().includes('review')) {
                    idReviewCount++;
                }
            });

            sendResponse({ 
                success: true, 
                count: 0, 
                genuine: 0, 
                fake: 0, 
                error: 0,
                debug: {
                    url: window.location.href,
                    title: document.title,
                    allDivs: allDivs,
                    classReviewCount: classReviewCount,
                    idReviewCount: idReviewCount,
                    bodyLength: document.body ? document.body.innerText.length : 0
                }
            });
            return true;
        }

        let promises = Array.from(reviews).map(review => {
            let bodyElement = review.querySelector('[data-hook="review-body"]') ||
                              review.querySelector('.review-body') ||
                              review.querySelector('[data-hook="review-body"] span') || 
                              review.querySelector('.review-text-content') ||
                              review.querySelector('.review-text') ||
                              review.querySelector('.a-size-base.review-text');
            if (!bodyElement) {
                console.log("Skipped review because bodyElement was not found:", review);
                return Promise.resolve({ status: "skipped" });
            }
            
            let reviewText = bodyElement.innerText;

            // Extract rating
            let rating = 5;
            let ratingElement = review.querySelector('[data-hook="review-star-rating"], [data-hook="cmps-review-star-rating"], .review-rating, .a-icon-star, .a-icon-star-small, .a-star-svg');
            if (ratingElement) {
                // Some elements keep rating text inside visually hidden spans
                let match = ratingElement.innerText.match(/(\d+(\.\d+)?)/);
                if (!match) {
                    let altText = ratingElement.querySelector('.a-icon-alt');
                    if (altText) {
                        match = altText.innerText.match(/(\d+(\.\d+)?)/) || altText.textContent.match(/(\d+(\.\d+)?)/);
                    }
                }
                if (match) rating = parseInt(match[1]);
            }

            // Extract helpful votes
            let helpful_vote = 0;
            let helpfulElement = review.querySelector('[data-hook="helpful-vote-statement"], .cr-vote-text');
            if (helpfulElement) {
                let text = helpfulElement.innerText.toLowerCase().replace(/,/g, '');
                if (text.includes("one person")) {
                    helpful_vote = 1;
                } else {
                    let match = text.match(/(\d+)/);
                    if (match) helpful_vote = parseInt(match[1]);
                }
            }

            // Extract verified purchase
            let verified_purchase = 0;
            if (review.querySelector('[data-hook="avp-badge"]')) {
                verified_purchase = 1;
            } else if (review.innerText && review.innerText.includes("Verified Purchase")) {
                verified_purchase = 1;
            } else if (review.textContent && review.textContent.includes("Verified Purchase")) {
                verified_purchase = 1;
            }

            return fetch("http://127.0.0.1:8000/predict", {
                method: "POST",
                mode: "cors",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    review_text: reviewText,
                    rating: rating,
                    helpful_vote: helpful_vote,
                    verified_purchase: verified_purchase
                })
            })
            .then(response => {
                if (!response.ok) {
                    throw new Error("HTTP error " + response.status);
                }
                return response.json();
            })
            .then(data => {
                console.log("Prediction:", data);

                if (data.raw_prediction === 1 || data.prediction === "Fake Review") {
                    bodyElement.style.setProperty("background-color", "rgba(239, 68, 68, 0.15)", "important");
                    bodyElement.style.setProperty("border-left", "4px solid #ef4444", "important");
                    bodyElement.style.setProperty("padding-left", "12px", "important");
                    bodyElement.style.setProperty("padding-top", "8px", "important");
                    bodyElement.style.setProperty("padding-bottom", "8px", "important");
                    bodyElement.style.setProperty("display", "block", "important");
                    bodyElement.style.setProperty("border-radius", "0 4px 4px 0", "important");
                    bodyElement.style.setProperty("transition", "background-color 0.2s ease, transform 0.2s ease", "important");
                    
                    // Clear background color on children to avoid blockages
                    bodyElement.querySelectorAll("*").forEach(child => {
                        child.style.setProperty("background-color", "transparent", "important");
                    });

                    // Premium hover effect
                    bodyElement.addEventListener("mouseenter", () => {
                        bodyElement.style.setProperty("background-color", "rgba(239, 68, 68, 0.25)", "important");
                        bodyElement.style.setProperty("transform", "translateX(2px)", "important");
                    });
                    bodyElement.addEventListener("mouseleave", () => {
                        bodyElement.style.setProperty("background-color", "rgba(239, 68, 68, 0.15)", "important");
                        bodyElement.style.setProperty("transform", "none", "important");
                    });

                    return { status: "fake" };
                } else {
                    bodyElement.style.setProperty("background-color", "rgba(16, 185, 129, 0.15)", "important");
                    bodyElement.style.setProperty("border-left", "4px solid #10b981", "important");
                    bodyElement.style.setProperty("padding-left", "12px", "important");
                    bodyElement.style.setProperty("padding-top", "8px", "important");
                    bodyElement.style.setProperty("padding-bottom", "8px", "important");
                    bodyElement.style.setProperty("display", "block", "important");
                    bodyElement.style.setProperty("border-radius", "0 4px 4px 0", "important");
                    bodyElement.style.setProperty("transition", "background-color 0.2s ease, transform 0.2s ease", "important");

                    // Clear background color on children to avoid blockages
                    bodyElement.querySelectorAll("*").forEach(child => {
                        child.style.setProperty("background-color", "transparent", "important");
                    });

                    // Premium hover effect
                    bodyElement.addEventListener("mouseenter", () => {
                        bodyElement.style.setProperty("background-color", "rgba(16, 185, 129, 0.25)", "important");
                        bodyElement.style.setProperty("transform", "translateX(2px)", "important");
                    });
                    bodyElement.addEventListener("mouseleave", () => {
                        bodyElement.style.setProperty("background-color", "rgba(16, 185, 129, 0.15)", "important");
                        bodyElement.style.setProperty("transform", "none", "important");
                    });

                    return { status: "genuine" };
                }
            })
            .catch(error => {
                console.error("API Error:", error);
                return { status: "error", error: error.message };
            });
        });

        Promise.all(promises).then(results => {
            let genuine = results.filter(r => r && r.status === "genuine").length;
            let fake = results.filter(r => r && r.status === "fake").length;
            let error = results.filter(r => r && r.status === "error").length;
            let skipped = results.filter(r => r && r.status === "skipped").length;

            sendResponse({
                success: true,
                count: reviews.length - skipped,
                genuine: genuine,
                fake: fake,
                error: error
            });
        }).catch(err => {
            sendResponse({ success: false, error: err.message });
        });

        return true; // Keep message channel open for sendResponse
    }

});
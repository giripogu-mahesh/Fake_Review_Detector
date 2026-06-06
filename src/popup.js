document.getElementById("checkReviews").addEventListener("click", async () => {
    const btn = document.getElementById("checkReviews");
    const btnText = btn.querySelector(".btn-text");
    const spinner = btn.querySelector(".spinner");
    const statusBox = document.getElementById("status");
    const statusTextEl = document.getElementById("statusText");
    
    try {
        let [currentTab] = await chrome.tabs.query({active: true, currentWindow: true});
        
        // Make sure it's an Amazon URL
        if (currentTab.url && (currentTab.url.includes("amazon.in") || currentTab.url.includes("amazon.com"))) {
            
            // Set loading state
            btn.classList.add("loading");
            btn.disabled = true;
            btnText.innerText = "Analyzing Content...";
            spinner.classList.remove("hidden");
            statusBox.classList.add("hidden");
            
            try {
                // Execute script directly in all frames of the page
                let injectionResults = await chrome.scripting.executeScript({
                    target: { tabId: currentTab.id, allFrames: true },
                    func: analyzeReviewsOnPage
                });

                // Reset button states
                btn.classList.remove("loading");
                btn.disabled = false;
                btnText.innerText = "Scan Page Again";
                spinner.classList.add("hidden");
                statusBox.classList.remove("hidden");

                // Sum up the results across all frames
                let totalCount = 0;
                let totalGenuine = 0;
                let totalFake = 0;
                let totalError = 0;
                let errors = [];

                if (injectionResults && injectionResults.length > 0) {
                    injectionResults.forEach(frameResult => {
                        const res = frameResult.result;
                        if (res) {
                            if (res.error) {
                                errors.push(res.error);
                            } else {
                                totalCount += res.count || 0;
                                totalGenuine += res.genuine || 0;
                                totalFake += res.fake || 0;
                                totalError += res.error || 0;
                            }
                        }
                    });
                }

                if (totalCount === 0) {
                    if (errors.length > 0) {
                        statusTextEl.innerHTML = `Error checking reviews:<br><small style='color:var(--danger)'>${errors[0]}</small>`;
                    } else {
                        statusTextEl.innerHTML = "No reviews found on this page.<br><small style='opacity:0.7'>Make sure you are on a product page with reviews visible on screen.</small>";
                    }
                } else {
                    statusTextEl.innerHTML = "Successfully Scanned";
                }
            } catch (err) {
                console.error("Injection Error:", err);
                resetButton(btn, btnText, spinner);
                statusTextEl.innerText = "Error: Could not run script on the page. Please reload the tab and try again.";
                statusBox.classList.remove("hidden");
            }
            
        } else {
            statusBox.classList.remove("hidden");
            statusTextEl.innerHTML = "<span style='color: var(--danger); font-weight: 500;'>This extension only works on Amazon product pages.</span>";
        }
    } catch (error) {
        console.error("Popup execution error:", error);
        resetButton(btn, btnText, spinner);
    }
});

function resetButton(btn, btnText, spinner) {
    btn.classList.remove("loading");
    btn.disabled = false;
    btnText.innerText = "Scan Page for Fake Reviews";
    spinner.classList.add("hidden");
}

// Self-contained function to execute inside the tab (main page and any iframes)
async function analyzeReviewsOnPage() {
    let candidateReviews = new Set();

    // 1. Collect standard reviews
    document.querySelectorAll('[data-hook="review"], [id^="customer_review-"], .review, .a-section.review, .cr-review-card').forEach(el => {
        candidateReviews.add(el);
    });
    
    // 2. Heuristic search: Search by 'Reviewed in' text signature (every Amazon review has this)
    document.querySelectorAll('*').forEach(el => {
        if (el.children.length === 0 && el.innerText && el.innerText.includes('Reviewed in')) {
            let current = el.parentElement;
            let depth = 0;
            while (current && depth < 6) {
                if (current.tagName === 'DIV' || current.tagName === 'LI') {
                    if (!current.closest('#averageCustomerReviews') && !current.closest('.reviews-medley-header')) {
                        candidateReviews.add(current);
                        break;
                    }
                }
                current = current.parentElement;
                depth++;
            }
        }
    });

    // 3. Heuristic search: Star rating parent traversal
    let starElements = document.querySelectorAll('.a-icon-star, .a-star-svg, [data-hook*="star-rating"], .review-rating, .a-icon-star-small');
    starElements.forEach(star => {
        if (star.closest('#averageCustomerReviews') || star.closest('.reviews-medley-header') || star.closest('.rating-summary')) {
            return;
        }
        let current = star.parentElement;
        let depth = 0;
        while (current && depth < 6) {
            if (current.tagName === 'DIV' || current.tagName === 'LI') {
                candidateReviews.add(current);
                break;
            }
            current = current.parentElement;
            depth++;
        }
    });

    let reviews = Array.from(candidateReviews);

    if (reviews.length === 0) {
        return { count: 0, genuine: 0, fake: 0, error: 0 };
    }

    let promises = reviews.map(review => {
        let bodyElement = review.querySelector('[data-hook="review-body"]') ||
                          review.querySelector('.review-body') ||
                          review.querySelector('[data-hook="review-body"] span') || 
                          review.querySelector('.review-text-content') ||
                          review.querySelector('.review-text') ||
                          review.querySelector('.review-data') ||
                          review.querySelector('.a-size-base.review-text');
        
        if (!bodyElement) {
            // Find any child span/div that has text longer than 20 chars, and does not contain dates or metadata
            let candidateSpans = Array.from(review.querySelectorAll('span, div'));
            bodyElement = candidateSpans.find(el => {
                let text = el.innerText.trim();
                return text.length > 20 && 
                       !text.includes('Reviewed in') && 
                       !text.includes('out of 5 stars') && 
                       !text.includes('Verified Purchase') &&
                       !text.includes('Helpful') &&
                       !text.includes('Report');
            });
        }

        if (!bodyElement) return Promise.resolve({ status: "skipped" });
        
        let reviewText = bodyElement.innerText;

        // Extract rating
        let rating = 5;
        let ratingElement = review.querySelector('[data-hook="review-star-rating"], [data-hook="cmps-review-star-rating"], .review-rating, .a-icon-star, .a-icon-star-small, .a-star-svg');
        if (ratingElement) {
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
            if (!response.ok) throw new Error("HTTP error " + response.status);
            return response.json();
        })
        .then(data => {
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
            return { status: "error", error: error.message };
        });
    });

    return Promise.all(promises).then(results => {
        let genuine = results.filter(r => r && r.status === "genuine").length;
        let fake = results.filter(r => r && r.status === "fake").length;
        let error = results.filter(r => r && r.status === "error").length;
        let skipped = results.filter(r => r && r.status === "skipped").length;

        return {
            count: reviews.length - skipped,
            genuine: genuine,
            fake: fake,
            error: error
        };
    }).catch(err => {
        return { error: err.message };
    });
}
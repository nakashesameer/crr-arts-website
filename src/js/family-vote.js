/**
 * Family Title Competition - Phase 2: Voting
 * Load suggestions from Firebase, handle voting
 */

// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCmF3QReXBeZD-IxxgPPLZ8iF7_Tb2FKHU",
    authDomain: "crr-website-comments.firebaseapp.com",
    projectId: "crr-website-comments",
    storageBucket: "crr-website-comments.firebasestorage.app",
    messagingSenderId: "902796568529",
    appId: "1:902796568529:web:d39d1ce01dd490296da2f0"
};

const APP_CHECK_SITE_KEY = '6LfmENItAAAAAPUP3KJNVqzlzeYPzrs1W6qWBfo_';
const USE_EMULATOR = false;
const EMULATOR_HOST = 'localhost';
const EMULATOR_PORT = 8080;

const VOTES_STORAGE_KEY = 'familyTitles_votes';
const SUBMITTED_KEY = 'familyTitles_submitted';

let db = null;
let artworkSuggestions = {};
let saveTimeout = null;

/**
 * Initialize Firebase
 */
function initFirebase() {
    try {
        if (!firebase.apps.length) {
            firebase.initializeApp(firebaseConfig);
        }

        if (APP_CHECK_SITE_KEY && !USE_EMULATOR && typeof firebase.appCheck === 'function') {
            firebase.appCheck().activate(APP_CHECK_SITE_KEY, true);
        }

        db = firebase.firestore();

        if (USE_EMULATOR) {
            db.useEmulator(EMULATOR_HOST, EMULATOR_PORT);
            console.log('Using Firestore emulator');
        }

        return true;
    } catch (error) {
        console.error('Error initializing Firebase:', error);
        return false;
    }
}

/**
 * Get or create voter ID
 */
function getVoterId() {
    let voterId = localStorage.getItem('familyTitles_voterId');
    if (!voterId) {
        voterId = 'voter_' + Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
        localStorage.setItem('familyTitles_voterId', voterId);
    }
    return voterId;
}

/**
 * Get saved votes from localStorage
 */
function getSavedVotes() {
    try {
        const saved = localStorage.getItem(VOTES_STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch {
        return null;
    }
}

/**
 * Save votes to localStorage
 */
function saveVotesToLocalStorage() {
    const votes = {};

    document.querySelectorAll('.voting-card').forEach(card => {
        const filename = card.dataset.filename;
        const selected = card.querySelector('input[type="radio"]:checked');
        if (selected) {
            votes[filename] = {
                selectedTitle: selected.dataset.title,
                originalSuggester: selected.dataset.suggester
            };
        }
    });

    const data = {
        voterId: getVoterId(),
        lastSaved: new Date().toISOString(),
        votes
    };

    localStorage.setItem(VOTES_STORAGE_KEY, JSON.stringify(data));
    updateProgress();
}

/**
 * Debounced save
 */
function debouncedSaveVotes() {
    if (saveTimeout) {
        clearTimeout(saveTimeout);
    }
    saveTimeout = setTimeout(saveVotesToLocalStorage, 300);
}

/**
 * Check if user has already voted
 */
function hasAlreadyVoted() {
    try {
        const submitted = localStorage.getItem(SUBMITTED_KEY);
        if (submitted) {
            const data = JSON.parse(submitted);
            return data.votesSubmitted === true;
        }
    } catch {
        // Ignore
    }
    return false;
}

/**
 * Load all suggestions from Firebase
 */
async function loadSuggestions() {
    const loadingState = document.getElementById('loading-state');
    const emptyState = document.getElementById('empty-state');
    const votingGrid = document.getElementById('voting-grid');
    const progressSection = document.getElementById('progress-section');
    const submitSection = document.getElementById('submit-section');

    try {
        const snapshot = await db.collection('titleSuggestions').get();

        if (snapshot.empty) {
            loadingState.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }

        // Group suggestions by artwork
        artworkSuggestions = {};

        snapshot.forEach(doc => {
            const data = doc.data();
            const filename = data.artworkFilename;

            if (!artworkSuggestions[filename]) {
                artworkSuggestions[filename] = [];
            }

            // Add suggestion1
            if (data.suggestion1) {
                artworkSuggestions[filename].push({
                    title: data.suggestion1,
                    suggester: data.participantName,
                    timestamp: data.timestamp
                });
            }

            // Add suggestion2 if present
            if (data.suggestion2) {
                artworkSuggestions[filename].push({
                    title: data.suggestion2,
                    suggester: data.participantName,
                    timestamp: data.timestamp
                });
            }
        });

        // Deduplicate identical titles (keep first submitted)
        Object.keys(artworkSuggestions).forEach(filename => {
            const seen = new Map();
            artworkSuggestions[filename] = artworkSuggestions[filename].filter(suggestion => {
                const titleLower = suggestion.title.toLowerCase().trim();
                if (seen.has(titleLower)) {
                    return false;
                }
                seen.set(titleLower, true);
                return true;
            });
        });

        // Build voting UI
        buildVotingUI();

        // Restore saved votes
        const savedVotes = getSavedVotes();
        if (savedVotes && savedVotes.votes) {
            restoreVotes(savedVotes.votes);
        }

        loadingState.style.display = 'none';
        votingGrid.style.display = 'grid';
        progressSection.style.display = 'block';
        submitSection.style.display = 'block';

        updateProgress();

    } catch (error) {
        console.error('Error loading suggestions:', error);
        loadingState.innerHTML = '<p class="error-message">Failed to load suggestions. Please refresh the page.</p>';
    }
}

/**
 * Build voting UI from suggestions
 */
function buildVotingUI() {
    const grid = document.getElementById('voting-grid');
    grid.innerHTML = '';

    // Sort by filename for consistent order
    const sortedFilenames = Object.keys(artworkSuggestions).sort();

    document.getElementById('total-count').textContent = sortedFilenames.length;

    sortedFilenames.forEach((filename, index) => {
        const suggestions = artworkSuggestions[filename];
        if (suggestions.length === 0) return;

        const card = document.createElement('div');
        card.className = 'voting-card';
        card.dataset.filename = filename;

        // Image
        const imageNum = filename.replace('artwork-', '').replace('.jpg', '');
        const imagePath = `/images/${filename}`;

        let optionsHtml = suggestions.map((suggestion, i) => `
            <label class="vote-option">
                <input type="radio"
                       name="vote-${index}"
                       data-filename="${filename}"
                       data-title="${escapeAttr(suggestion.title)}"
                       data-suggester="${escapeAttr(suggestion.suggester)}">
                <span class="vote-label">${escapeHtml(suggestion.title)}</span>
            </label>
        `).join('');

        card.innerHTML = `
            <div class="voting-image">
                <img src="${imagePath}" alt="Artwork ${imageNum}" loading="lazy">
            </div>
            <div class="voting-options">
                <p class="voting-prompt">Choose the best title:</p>
                <div class="options-list">
                    ${optionsHtml}
                </div>
            </div>
        `;

        // Add change listener
        card.querySelectorAll('input[type="radio"]').forEach(radio => {
            radio.addEventListener('change', () => {
                debouncedSaveVotes();
                card.classList.add('voted');
            });
        });

        grid.appendChild(card);
    });
}

/**
 * Restore saved votes to form
 */
function restoreVotes(votes) {
    Object.entries(votes).forEach(([filename, vote]) => {
        const card = document.querySelector(`.voting-card[data-filename="${filename}"]`);
        if (card) {
            const radio = card.querySelector(`input[data-title="${escapeAttr(vote.selectedTitle)}"]`);
            if (radio) {
                radio.checked = true;
                card.classList.add('voted');
            }
        }
    });
}

/**
 * Update progress bar
 */
function updateProgress() {
    const cards = document.querySelectorAll('.voting-card');
    let votedCount = 0;

    cards.forEach(card => {
        if (card.querySelector('input[type="radio"]:checked')) {
            votedCount++;
        }
    });

    const total = cards.length;
    const percentage = total > 0 ? (votedCount / total) * 100 : 0;

    document.getElementById('progress-count').textContent = votedCount;
    document.getElementById('progress-fill').style.width = `${percentage}%`;

    // Enable submit if at least one vote
    document.getElementById('submit-votes').disabled = votedCount === 0;
}

/**
 * Submit votes to Firebase
 */
async function submitVotes() {
    const submitBtn = document.getElementById('submit-votes');
    const feedback = document.getElementById('submit-feedback');
    const voterId = getVoterId();

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';
    feedback.textContent = '';
    feedback.className = 'form-feedback';

    try {
        const votes = [];

        document.querySelectorAll('.voting-card').forEach(card => {
            const filename = card.dataset.filename;
            const selected = card.querySelector('input[type="radio"]:checked');

            if (selected) {
                votes.push({
                    voterId,
                    artworkFilename: filename,
                    selectedTitle: selected.dataset.title,
                    originalSuggester: selected.dataset.suggester,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
            }
        });

        if (votes.length === 0) {
            showFeedback('Please vote for at least one painting.', 'error');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit My Votes';
            return;
        }

        // Batch write votes
        const batch = db.batch();

        votes.forEach(vote => {
            // Use voterId + artwork as document ID to prevent duplicate votes
            const docId = `${voterId}_${vote.artworkFilename}`;
            const docRef = db.collection('titleVotes').doc(docId);
            batch.set(docRef, vote);
        });

        await batch.commit();

        // Mark as voted locally
        const submitted = JSON.parse(localStorage.getItem(SUBMITTED_KEY) || '{}');
        submitted.votesSubmitted = true;
        localStorage.setItem(SUBMITTED_KEY, JSON.stringify(submitted));

        // Clear vote data
        localStorage.removeItem(VOTES_STORAGE_KEY);

        showFeedback(`Success! ${votes.length} votes submitted.`, 'success');

        // Show success state
        document.getElementById('submit-section').innerHTML = `
            <div class="success-message">
                <h3>Thank you for voting!</h3>
                <p>You voted on ${votes.length} paintings. Check out the results!</p>
                <a href="/title-winners.html" class="btn btn-primary">See Winners</a>
            </div>
        `;

        // Disable all inputs
        document.querySelectorAll('.voting-card input').forEach(input => {
            input.disabled = true;
        });

    } catch (error) {
        console.error('Error submitting votes:', error);
        showFeedback('Failed to submit votes. Please try again.', 'error');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit My Votes';
    }
}

/**
 * Show feedback message
 */
function showFeedback(message, type) {
    const feedback = document.getElementById('submit-feedback');
    feedback.textContent = message;
    feedback.className = `form-feedback form-feedback-${type}`;
}

/**
 * Escape HTML
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Escape attribute value
 */
function escapeAttr(text) {
    return text.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Initialize page
 */
document.addEventListener('DOMContentLoaded', () => {
    if (typeof firebase === 'undefined') {
        console.error('Firebase SDK not loaded');
        document.getElementById('loading-state').innerHTML =
            '<p class="error-message">Voting is temporarily unavailable.</p>';
        return;
    }

    if (!initFirebase()) {
        console.error('Failed to initialize Firebase');
        return;
    }

    // Check if already voted
    if (hasAlreadyVoted()) {
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('submitted-banner').style.display = 'block';
        return;
    }

    // Load suggestions and build UI
    loadSuggestions();

    // Submit button
    document.getElementById('submit-votes').addEventListener('click', submitVotes);
});

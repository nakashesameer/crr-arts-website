/**
 * Family Title Competition - Phase 2: Ranked Choice Voting
 * Load suggestions from Firebase, handle ranked voting with 3 choices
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

// Points for each rank
const RANK_POINTS = { 1: 3, 2: 2, 3: 1 };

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
        const rank1 = card.querySelector('.rank-select[data-rank="1"]');
        const rank2 = card.querySelector('.rank-select[data-rank="2"]');
        const rank3 = card.querySelector('.rank-select[data-rank="3"]');

        const choices = {};
        if (rank1 && rank1.value) {
            choices.rank1 = {
                title: rank1.value,
                suggester: rank1.options[rank1.selectedIndex].dataset.suggester
            };
        }
        if (rank2 && rank2.value) {
            choices.rank2 = {
                title: rank2.value,
                suggester: rank2.options[rank2.selectedIndex].dataset.suggester
            };
        }
        if (rank3 && rank3.value) {
            choices.rank3 = {
                title: rank3.value,
                suggester: rank3.options[rank3.selectedIndex].dataset.suggester
            };
        }

        if (Object.keys(choices).length > 0) {
            votes[filename] = choices;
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

            // Support both old and new format
            const title = data.suggestion || data.suggestion1;
            if (title) {
                artworkSuggestions[filename].push({
                    title: title,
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
        submitSection.style.display = 'flex';

        updateProgress();

    } catch (error) {
        console.error('Error loading suggestions:', error);
        loadingState.innerHTML = '<p class="error-message">Failed to load suggestions. Please refresh the page.</p>';
    }
}

/**
 * Build voting UI with ranked dropdowns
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

        const imagePath = `/images/${filename}`;

        // Build dropdown options
        const buildOptions = (excludeValues = []) => {
            let options = '<option value="">-- Select --</option>';
            suggestions.forEach(s => {
                if (!excludeValues.includes(s.title)) {
                    options += `<option value="${escapeAttr(s.title)}" data-suggester="${escapeAttr(s.suggester)}">${escapeHtml(s.title)}</option>`;
                }
            });
            return options;
        };

        // Only show dropdowns if there are enough suggestions
        const showRank2 = suggestions.length >= 2;
        const showRank3 = suggestions.length >= 3;

        card.innerHTML = `
            <div class="voting-image">
                <img src="${imagePath}" alt="Artwork" loading="lazy">
            </div>
            <div class="voting-options">
                <div class="rank-group">
                    <label>1st Choice <span class="points">(3 pts)</span></label>
                    <select class="rank-select" data-rank="1" data-filename="${filename}">
                        ${buildOptions()}
                    </select>
                </div>
                ${showRank2 ? `
                <div class="rank-group">
                    <label>2nd Choice <span class="points">(2 pts)</span></label>
                    <select class="rank-select" data-rank="2" data-filename="${filename}">
                        ${buildOptions()}
                    </select>
                </div>
                ` : ''}
                ${showRank3 ? `
                <div class="rank-group">
                    <label>3rd Choice <span class="points">(1 pt)</span></label>
                    <select class="rank-select" data-rank="3" data-filename="${filename}">
                        ${buildOptions()}
                    </select>
                </div>
                ` : ''}
            </div>
        `;

        // Add change listeners to update dependent dropdowns
        const selects = card.querySelectorAll('.rank-select');
        selects.forEach(select => {
            select.addEventListener('change', () => {
                updateDependentDropdowns(card);
                debouncedSaveVotes();
            });
        });

        grid.appendChild(card);
    });
}

/**
 * Update dependent dropdowns when a selection is made
 */
function updateDependentDropdowns(card) {
    const filename = card.dataset.filename;
    const suggestions = artworkSuggestions[filename];

    const rank1 = card.querySelector('.rank-select[data-rank="1"]');
    const rank2 = card.querySelector('.rank-select[data-rank="2"]');
    const rank3 = card.querySelector('.rank-select[data-rank="3"]');

    const rank1Value = rank1 ? rank1.value : '';
    const rank2Value = rank2 ? rank2.value : '';

    // Update rank 2 options (exclude rank 1 selection)
    if (rank2) {
        const currentRank2 = rank2.value;
        rank2.innerHTML = '<option value="">-- Select --</option>';
        suggestions.forEach(s => {
            if (s.title !== rank1Value) {
                const selected = s.title === currentRank2 ? ' selected' : '';
                rank2.innerHTML += `<option value="${escapeAttr(s.title)}" data-suggester="${escapeAttr(s.suggester)}"${selected}>${escapeHtml(s.title)}</option>`;
            }
        });
        // Clear if current selection was excluded
        if (rank1Value === currentRank2) {
            rank2.value = '';
        }
    }

    // Update rank 3 options (exclude rank 1 and rank 2 selections)
    if (rank3) {
        const currentRank3 = rank3.value;
        const excludeValues = [rank1Value, rank2 ? rank2.value : ''].filter(v => v);
        rank3.innerHTML = '<option value="">-- Select --</option>';
        suggestions.forEach(s => {
            if (!excludeValues.includes(s.title)) {
                const selected = s.title === currentRank3 ? ' selected' : '';
                rank3.innerHTML += `<option value="${escapeAttr(s.title)}" data-suggester="${escapeAttr(s.suggester)}"${selected}>${escapeHtml(s.title)}</option>`;
            }
        });
        // Clear if current selection was excluded
        if (excludeValues.includes(currentRank3)) {
            rank3.value = '';
        }
    }

    // Update card styling
    if (rank1Value) {
        card.classList.add('voted');
    } else {
        card.classList.remove('voted');
    }
}

/**
 * Restore saved votes to form
 */
function restoreVotes(votes) {
    Object.entries(votes).forEach(([filename, choices]) => {
        const card = document.querySelector(`.voting-card[data-filename="${filename}"]`);
        if (!card) return;

        // Restore in order: rank1, then rank2, then rank3
        if (choices.rank1) {
            const rank1 = card.querySelector('.rank-select[data-rank="1"]');
            if (rank1) {
                rank1.value = choices.rank1.title;
                updateDependentDropdowns(card);
            }
        }
        if (choices.rank2) {
            const rank2 = card.querySelector('.rank-select[data-rank="2"]');
            if (rank2) {
                rank2.value = choices.rank2.title;
                updateDependentDropdowns(card);
            }
        }
        if (choices.rank3) {
            const rank3 = card.querySelector('.rank-select[data-rank="3"]');
            if (rank3) {
                rank3.value = choices.rank3.title;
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
        const rank1 = card.querySelector('.rank-select[data-rank="1"]');
        if (rank1 && rank1.value) {
            votedCount++;
        }
    });

    const total = cards.length;
    const percentage = total > 0 ? (votedCount / total) * 100 : 0;

    document.getElementById('progress-count').textContent = votedCount;
    document.getElementById('progress-fill').style.width = `${percentage}%`;

    // Enable submit if at least one vote
    const submitBtn = document.getElementById('submit-votes');
    submitBtn.disabled = votedCount === 0;

    // Update button text
    if (votedCount > 0) {
        if (votedCount === total) {
            submitBtn.textContent = `Submit All ${total} Votes`;
        } else {
            submitBtn.textContent = `Submit ${votedCount} of ${total} Votes`;
        }
    } else {
        submitBtn.textContent = 'Submit Votes';
    }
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
            const rank1 = card.querySelector('.rank-select[data-rank="1"]');
            const rank2 = card.querySelector('.rank-select[data-rank="2"]');
            const rank3 = card.querySelector('.rank-select[data-rank="3"]');

            // Build ranked choices array
            const rankedChoices = [];

            if (rank1 && rank1.value) {
                rankedChoices.push({
                    rank: 1,
                    points: RANK_POINTS[1],
                    title: rank1.value,
                    suggester: rank1.options[rank1.selectedIndex].dataset.suggester
                });
            }
            if (rank2 && rank2.value) {
                rankedChoices.push({
                    rank: 2,
                    points: RANK_POINTS[2],
                    title: rank2.value,
                    suggester: rank2.options[rank2.selectedIndex].dataset.suggester
                });
            }
            if (rank3 && rank3.value) {
                rankedChoices.push({
                    rank: 3,
                    points: RANK_POINTS[3],
                    title: rank3.value,
                    suggester: rank3.options[rank3.selectedIndex].dataset.suggester
                });
            }

            if (rankedChoices.length > 0) {
                votes.push({
                    voterId,
                    artworkFilename: filename,
                    rankedChoices,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
            }
        });

        if (votes.length === 0) {
            showFeedback('Please vote for at least one painting.', 'error');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit Votes';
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
                <p>You ranked titles for ${votes.length} paintings. Check out the results!</p>
                <a href="/title-winners.html" class="btn btn-primary">See Winners</a>
            </div>
        `;

        // Disable all inputs
        document.querySelectorAll('.voting-card select').forEach(select => {
            select.disabled = true;
        });

    } catch (error) {
        console.error('Error submitting votes:', error);
        showFeedback('Failed to submit votes. Please try again.', 'error');
        submitBtn.disabled = false;
        updateProgress();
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
    return String(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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

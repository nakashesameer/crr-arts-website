/**
 * Family Title Competition - Phase 1: Suggestions
 * Handles auto-save, localStorage, Firebase submission
 */

// Firebase configuration (same as comments.js)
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

const STORAGE_KEY = 'familyTitles_suggestions';
const SUBMITTED_KEY = 'familyTitles_submitted';

let db = null;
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
 * Get saved data from localStorage
 */
function getSavedData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch {
        return null;
    }
}

/**
 * Save data to localStorage with debounce
 */
function saveToLocalStorage() {
    const participantName = document.getElementById('participant-name').value.trim();
    const artworks = {};

    document.querySelectorAll('.suggestion-card').forEach(card => {
        const filename = card.dataset.filename;
        const title1 = card.querySelector('.title1').value.trim();
        const title2 = card.querySelector('.title2').value.trim();

        if (title1 || title2) {
            artworks[filename] = {
                suggestion1: title1,
                suggestion2: title2
            };
        }
    });

    const data = {
        participantName,
        lastSaved: new Date().toISOString(),
        artworks
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    updateProgress();
}

/**
 * Debounced save - waits 500ms after typing stops
 */
function debouncedSave() {
    if (saveTimeout) {
        clearTimeout(saveTimeout);
    }
    saveTimeout = setTimeout(saveToLocalStorage, 500);
}

/**
 * Restore saved data to form
 */
function restoreFromLocalStorage(data) {
    if (!data) return;

    if (data.participantName) {
        document.getElementById('participant-name').value = data.participantName;
    }

    if (data.artworks) {
        Object.entries(data.artworks).forEach(([filename, suggestions]) => {
            const card = document.querySelector(`.suggestion-card[data-filename="${filename}"]`);
            if (card) {
                if (suggestions.suggestion1) {
                    const input1 = card.querySelector('.title1');
                    input1.value = suggestions.suggestion1;
                    updateCharCount(input1);
                }
                if (suggestions.suggestion2) {
                    const input2 = card.querySelector('.title2');
                    input2.value = suggestions.suggestion2;
                    updateCharCount(input2);
                }
            }
        });
    }

    updateProgress();
}

/**
 * Clear saved data and form
 */
function clearSavedData() {
    localStorage.removeItem(STORAGE_KEY);
    document.getElementById('participant-name').value = '';
    document.querySelectorAll('.title-input').forEach(input => {
        input.value = '';
        updateCharCount(input);
    });
    updateProgress();
}

/**
 * Update progress bar and count
 */
function updateProgress() {
    const cards = document.querySelectorAll('.suggestion-card');
    let count = 0;

    cards.forEach(card => {
        const title1 = card.querySelector('.title1').value.trim();
        if (title1) count++;
    });

    const total = cards.length;
    const percentage = (count / total) * 100;

    document.getElementById('progress-count').textContent = count;
    document.getElementById('progress-fill').style.width = `${percentage}%`;

    // Enable submit button if name is entered and at least one suggestion exists
    const nameEntered = document.getElementById('participant-name').value.trim().length > 0;
    const submitBtn = document.getElementById('submit-suggestions');
    submitBtn.disabled = !(nameEntered && count > 0);

    // Update button text to show count
    if (count > 0) {
        if (count === total) {
            submitBtn.textContent = `Submit All ${total} Suggestions`;
        } else {
            submitBtn.textContent = `Submit ${count} of ${total} Suggestions`;
        }
    } else {
        submitBtn.textContent = 'Submit Suggestions';
    }
}

/**
 * Update character count for input
 */
function updateCharCount(input) {
    const counter = input.parentElement.querySelector('.char-current');
    if (counter) {
        counter.textContent = input.value.length;
    }
}

/**
 * Check if user has already submitted
 */
function hasAlreadySubmitted() {
    try {
        const submitted = localStorage.getItem(SUBMITTED_KEY);
        if (submitted) {
            const data = JSON.parse(submitted);
            return data.suggestionsSubmitted === true;
        }
    } catch {
        // Ignore
    }
    return false;
}

/**
 * Check Firestore for duplicate submission by name
 */
async function checkDuplicateParticipant(name) {
    const docId = name.toLowerCase().replace(/\s+/g, '_');
    const doc = await db.collection('competitionParticipants').doc(docId).get();
    return doc.exists;
}

/**
 * Submit all suggestions to Firebase
 */
async function submitSuggestions() {
    const submitBtn = document.getElementById('submit-suggestions');
    const feedback = document.getElementById('submit-feedback');
    const participantName = document.getElementById('participant-name').value.trim();

    if (!participantName) {
        showFeedback('Please enter your name.', 'error');
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';
    feedback.textContent = '';
    feedback.className = 'form-feedback';

    try {
        // Check for duplicate participant
        const isDuplicate = await checkDuplicateParticipant(participantName);
        if (isDuplicate) {
            showFeedback(`Someone named "${participantName}" has already submitted. Please use a different name or contact the organizer.`, 'error');
            submitBtn.disabled = false;
            updateProgress(); // Restore button text
            return;
        }

        // Gather all suggestions
        const suggestions = [];
        const submissionId = `${participantName.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;

        document.querySelectorAll('.suggestion-card').forEach(card => {
            const filename = card.dataset.filename;
            const title1 = card.querySelector('.title1').value.trim();
            const title2 = card.querySelector('.title2').value.trim();

            if (title1) {
                suggestions.push({
                    participantName,
                    artworkFilename: filename,
                    suggestion1: title1,
                    suggestion2: title2 || null,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                    submissionId
                });
            }
        });

        if (suggestions.length === 0) {
            showFeedback('Please add at least one title suggestion.', 'error');
            submitBtn.disabled = false;
            updateProgress(); // Restore button text
            return;
        }

        // Use batch write for efficiency
        const batch = db.batch();

        // Add all suggestions
        suggestions.forEach(suggestion => {
            const docRef = db.collection('titleSuggestions').doc();
            batch.set(docRef, suggestion);
        });

        // Add participant record
        const participantId = participantName.toLowerCase().replace(/\s+/g, '_');
        const participantRef = db.collection('competitionParticipants').doc(participantId);
        batch.set(participantRef, {
            name: participantName,
            suggestionsSubmittedAt: firebase.firestore.FieldValue.serverTimestamp(),
            suggestionCount: suggestions.length
        });

        await batch.commit();

        // Mark as submitted locally
        localStorage.setItem(SUBMITTED_KEY, JSON.stringify({
            suggestionsSubmitted: true,
            votesSubmitted: false
        }));

        // Clear suggestion data (keep submitted flag)
        localStorage.removeItem(STORAGE_KEY);

        const totalPaintings = document.querySelectorAll('.suggestion-card').length;
        const isPartial = suggestions.length < totalPaintings;

        showFeedback(`Success! ${suggestions.length} of ${totalPaintings} suggestions submitted.`, 'success');

        // Show success state
        submitBtn.textContent = 'Submitted!';
        document.getElementById('submit-section').innerHTML = `
            <div class="success-message">
                <h3>Thank you for your suggestions!</h3>
                <p>You submitted titles for <strong>${suggestions.length} of ${totalPaintings}</strong> paintings.${isPartial ? ' (That\'s perfectly fine!)' : ''}</p>
                <p>Check back later for voting!</p>
                <a href="/family-vote.html" class="btn btn-primary">Go to Voting Page</a>
            </div>
        `;

        // Disable all inputs
        document.querySelectorAll('.title-input, #participant-name').forEach(input => {
            input.disabled = true;
        });

    } catch (error) {
        console.error('Error submitting suggestions:', error);
        showFeedback('Failed to submit. Please try again.', 'error');
        submitBtn.disabled = false;
        updateProgress(); // Restore button text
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
 * Initialize page
 */
document.addEventListener('DOMContentLoaded', () => {
    // Check if Firebase is available
    if (typeof firebase === 'undefined') {
        console.error('Firebase SDK not loaded');
        return;
    }

    if (!initFirebase()) {
        console.error('Failed to initialize Firebase');
        return;
    }

    // Check if already submitted
    if (hasAlreadySubmitted()) {
        document.getElementById('submitted-banner').style.display = 'block';
        document.getElementById('suggestion-grid').style.display = 'none';
        document.getElementById('submit-section').style.display = 'none';
        document.getElementById('progress-section').style.display = 'none';
        document.querySelector('.participant-name-section').style.display = 'none';
        return;
    }

    // Check for saved data
    const savedData = getSavedData();
    if (savedData && Object.keys(savedData.artworks || {}).length > 0) {
        document.getElementById('restore-banner').style.display = 'block';

        document.getElementById('restore-yes').addEventListener('click', () => {
            restoreFromLocalStorage(savedData);
            document.getElementById('restore-banner').style.display = 'none';
        });

        document.getElementById('restore-no').addEventListener('click', () => {
            clearSavedData();
            document.getElementById('restore-banner').style.display = 'none';
        });
    }

    // Set up auto-save on input
    document.querySelectorAll('.title-input').forEach(input => {
        input.addEventListener('input', () => {
            updateCharCount(input);
            debouncedSave();
        });
    });

    document.getElementById('participant-name').addEventListener('input', debouncedSave);

    // Submit button
    document.getElementById('submit-suggestions').addEventListener('click', submitSuggestions);

    // Initial progress update
    updateProgress();
});

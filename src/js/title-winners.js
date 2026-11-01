/**
 * Family Title Competition - Phase 3: Results
 * Compute winners using ranked choice points, build leaderboard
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

let db = null;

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
 * Load all data and compute results
 */
async function loadResults() {
    const loadingState = document.getElementById('loading-state');
    const emptyState = document.getElementById('empty-state');

    try {
        // Load votes and suggestions in parallel
        const [votesSnapshot, suggestionsSnapshot] = await Promise.all([
            db.collection('titleVotes').get(),
            db.collection('titleSuggestions').get()
        ]);

        if (votesSnapshot.empty) {
            loadingState.style.display = 'none';
            emptyState.style.display = 'block';
            document.getElementById('participation-links').style.display = 'block';
            return;
        }

        // Build suggestion lookup (for timestamps - tie-breaker)
        const suggestionTimestamps = {};
        suggestionsSnapshot.forEach(doc => {
            const data = doc.data();
            const title = data.suggestion || data.suggestion1;
            if (title) {
                const key = `${data.artworkFilename}|${title}`;
                suggestionTimestamps[key] = data.timestamp;
            }
        });

        // Calculate points per artwork per title
        const pointsByArtwork = {};
        const uniqueVoters = new Set();
        let totalVotesCast = 0;

        votesSnapshot.forEach(doc => {
            const data = doc.data();
            const filename = data.artworkFilename;

            uniqueVoters.add(data.voterId);

            if (!pointsByArtwork[filename]) {
                pointsByArtwork[filename] = {};
            }

            // Handle new ranked choice format
            if (data.rankedChoices && Array.isArray(data.rankedChoices)) {
                data.rankedChoices.forEach(choice => {
                    const title = choice.title;
                    const points = choice.points || 0;
                    const suggester = choice.suggester;

                    if (!pointsByArtwork[filename][title]) {
                        pointsByArtwork[filename][title] = {
                            points: 0,
                            voteCount: 0,
                            suggester,
                            timestamp: suggestionTimestamps[`${filename}|${title}`]
                        };
                    }

                    pointsByArtwork[filename][title].points += points;
                    pointsByArtwork[filename][title].voteCount++;
                    totalVotesCast++;
                });
            }
            // Handle old single-vote format for backwards compatibility
            else if (data.selectedTitle) {
                const title = data.selectedTitle;
                const suggester = data.originalSuggester;

                if (!pointsByArtwork[filename][title]) {
                    pointsByArtwork[filename][title] = {
                        points: 0,
                        voteCount: 0,
                        suggester,
                        timestamp: suggestionTimestamps[`${filename}|${title}`]
                    };
                }

                pointsByArtwork[filename][title].points += 3; // Treat as first choice
                pointsByArtwork[filename][title].voteCount++;
                totalVotesCast++;
            }
        });

        // Determine winners and build leaderboard
        const winners = {};
        const leaderboardScores = {};

        Object.entries(pointsByArtwork).forEach(([filename, titles]) => {
            // Sort by points (desc), then by vote count (desc), then by timestamp (asc)
            const sorted = Object.entries(titles).sort((a, b) => {
                if (b[1].points !== a[1].points) {
                    return b[1].points - a[1].points;
                }
                if (b[1].voteCount !== a[1].voteCount) {
                    return b[1].voteCount - a[1].voteCount;
                }
                // Tie-breaker: earlier submission wins
                const timeA = a[1].timestamp?.toMillis?.() || 0;
                const timeB = b[1].timestamp?.toMillis?.() || 0;
                return timeA - timeB;
            });

            if (sorted.length > 0) {
                const winningTitle = sorted[0][0];
                const winnerData = sorted[0][1];

                winners[filename] = {
                    title: winningTitle,
                    suggester: winnerData.suggester,
                    points: winnerData.points,
                    voteCount: winnerData.voteCount
                };

                // Add to leaderboard (count winning titles per suggester)
                const suggester = winnerData.suggester;
                if (!leaderboardScores[suggester]) {
                    leaderboardScores[suggester] = { wins: 0, totalPoints: 0 };
                }
                leaderboardScores[suggester].wins++;
                leaderboardScores[suggester].totalPoints += winnerData.points;
            }
        });

        // Sort leaderboard by wins, then by total points
        const leaderboard = Object.entries(leaderboardScores)
            .sort((a, b) => {
                if (b[1].wins !== a[1].wins) {
                    return b[1].wins - a[1].wins;
                }
                return b[1].totalPoints - a[1].totalPoints;
            })
            .map(([name, data], index) => ({
                rank: index + 1,
                name,
                wins: data.wins,
                totalPoints: data.totalPoints
            }));

        // Update stats
        document.getElementById('stat-titles').textContent = suggestionsSnapshot.size;
        document.getElementById('stat-voters').textContent = uniqueVoters.size;
        document.getElementById('stat-votes').textContent = totalVotesCast;

        // Build UI
        buildLeaderboard(leaderboard);
        buildWinnersGrid(winners);

        // Show sections
        loadingState.style.display = 'none';
        document.getElementById('leaderboard-section').style.display = 'block';
        document.getElementById('stats-section').style.display = 'flex';
        document.getElementById('winners-section').style.display = 'block';
        document.getElementById('participation-links').style.display = 'block';

        // Trigger confetti for the winner!
        if (leaderboard.length > 0) {
            triggerConfetti();
        }

    } catch (error) {
        console.error('Error loading results:', error);
        loadingState.innerHTML = '<p class="error-message">Failed to load results. Please refresh the page.</p>';
    }
}

/**
 * Build leaderboard UI
 */
function buildLeaderboard(leaderboard) {
    const container = document.getElementById('leaderboard');
    const prizeAnnouncement = document.getElementById('prize-announcement');

    if (leaderboard.length === 0) {
        container.innerHTML = '<p class="no-results">No winners yet!</p>';
        return;
    }

    const podiumClasses = ['gold', 'silver', 'bronze'];

    container.innerHTML = leaderboard.slice(0, 10).map((entry, index) => `
        <div class="leaderboard-entry ${index < 3 ? podiumClasses[index] : ''}">
            <span class="rank">${getRankEmoji(entry.rank)}</span>
            <span class="name">${escapeHtml(entry.name)}</span>
            <span class="wins">${entry.wins} win${entry.wins !== 1 ? 's' : ''} (${entry.totalPoints} pts)</span>
        </div>
    `).join('');

    // Winner announcement
    const winner = leaderboard[0];
    prizeAnnouncement.innerHTML = `
        <div class="winner-card">
            <h3>Congratulations!</h3>
            <p class="winner-name">${escapeHtml(winner.name)}</p>
            <p class="winner-achievement">${winner.wins} winning title${winner.wins !== 1 ? 's' : ''} with ${winner.totalPoints} total points!</p>
        </div>
    `;
}

/**
 * Build winners grid UI
 */
function buildWinnersGrid(winners) {
    const grid = document.getElementById('winners-grid');

    const sortedFilenames = Object.keys(winners).sort();

    grid.innerHTML = sortedFilenames.map(filename => {
        const winner = winners[filename];
        const imageNum = filename.replace('artwork-', '').replace('.jpg', '');

        return `
            <div class="winner-card-small">
                <div class="winner-image">
                    <img src="/images/${filename}" alt="Artwork ${imageNum}" loading="lazy">
                </div>
                <div class="winner-info">
                    <p class="winning-title">"${escapeHtml(winner.title)}"</p>
                    <p class="winning-suggester">by ${escapeHtml(winner.suggester)}</p>
                    <p class="winning-votes">${winner.points} points (${winner.voteCount} vote${winner.voteCount !== 1 ? 's' : ''})</p>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Get rank emoji/display
 */
function getRankEmoji(rank) {
    switch (rank) {
        case 1: return '🥇';
        case 2: return '🥈';
        case 3: return '🥉';
        default: return `#${rank}`;
    }
}

/**
 * Trigger CSS confetti animation
 */
function triggerConfetti() {
    const container = document.getElementById('confetti-container');
    container.classList.add('active');

    const colors = ['#f0c14b', '#ff6b6b', '#4ecdc4', '#95e1d3', '#f38181', '#aa96da', '#fcbad3'];
    const confettiCount = 100;

    for (let i = 0; i < confettiCount; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti';
        confetti.style.left = Math.random() * 100 + 'vw';
        confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        confetti.style.animationDuration = (Math.random() * 3 + 2) + 's';
        confetti.style.animationDelay = Math.random() * 2 + 's';

        // Random shape
        if (Math.random() > 0.5) {
            confetti.style.borderRadius = '50%';
        }

        container.appendChild(confetti);

        // Remove after animation
        setTimeout(() => {
            confetti.remove();
        }, 6000);
    }

    // Deactivate container after animation
    setTimeout(() => {
        container.classList.remove('active');
    }, 6000);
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
 * Initialize page
 */
document.addEventListener('DOMContentLoaded', () => {
    if (typeof firebase === 'undefined') {
        console.error('Firebase SDK not loaded');
        document.getElementById('loading-state').innerHTML =
            '<p class="error-message">Results are temporarily unavailable.</p>';
        return;
    }

    if (!initFirebase()) {
        console.error('Failed to initialize Firebase');
        return;
    }

    loadResults();
});

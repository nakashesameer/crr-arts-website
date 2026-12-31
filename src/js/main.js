/**
 * Art Portfolio - Main JavaScript
 */

document.addEventListener('DOMContentLoaded', () => {
    // Register Service Worker for PWA
    registerServiceWorker();

    // Set current year in footer
    const yearElement = document.getElementById('year');
    if (yearElement) {
        yearElement.textContent = new Date().getFullYear();
    }

    // Mobile Navigation
    initMobileNav();

    // Gallery: collection rows + full-screen viewer (only on the gallery page)
    // Tiles are generated at build time from src/_data/artworks.json
    if (document.querySelector('.collection')) {
        initCollections();
        initViewer();
    }
});

/**
 * Register Service Worker for PWA functionality
 */
function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
            .then((registration) => {
                console.log('Service Worker registered:', registration.scope);

                // Check for updates
                registration.addEventListener('updatefound', () => {
                    const newWorker = registration.installing;
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            // New version available
                            console.log('New version available! Refresh to update.');
                        }
                    });
                });
            })
            .catch((error) => {
                console.log('Service Worker registration failed:', error);
            });
    }
}

/**
 * Mobile Navigation Toggle
 */
function initMobileNav() {
    const navToggle = document.querySelector('.nav-toggle');
    const navLinks = document.querySelector('.nav-links');

    if (!navToggle || !navLinks) return;

    navToggle.addEventListener('click', () => {
        navToggle.classList.toggle('active');
        navLinks.classList.toggle('active');
        document.body.style.overflow = navLinks.classList.contains('active') ? 'hidden' : '';
    });

    // Close menu when clicking a link
    navLinks.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            navToggle.classList.remove('active');
            navLinks.classList.remove('active');
            document.body.style.overflow = '';
        });
    });
}

/**
 * Collection rows: arrow buttons scroll a row; "See all" opens it into a grid
 */
function initCollections() {
    document.querySelectorAll('.collection').forEach(section => {
        const track = section.querySelector('.collection-track');
        const seeAll = section.querySelector('.see-all');

        section.querySelectorAll('.row-scroll').forEach(btn => {
            btn.addEventListener('click', () => {
                const dir = Number(btn.dataset.dir);
                track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
            });
        });

        seeAll.addEventListener('click', () => {
            const expanded = section.classList.toggle('expanded');
            seeAll.setAttribute('aria-expanded', String(expanded));
            seeAll.textContent = expanded ? 'Show less' : 'See all';
            if (!expanded) section.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        });
    });
}

function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Full-screen viewer: one painting at a time, within its collection.
 * Swipe, arrow keys or the on-screen buttons move through the collection.
 */
function initViewer() {
    const viewer = document.getElementById('viewer');
    if (!viewer) return;

    const image = document.getElementById('viewer-image');
    const count = document.getElementById('viewer-count');
    const title = document.getElementById('viewer-title');
    const description = document.getElementById('viewer-description');
    const closeBtn = viewer.querySelector('.viewer-close');

    let items = [];      // tiles of the open collection
    let groupName = '';
    let index = 0;
    let opener = null;   // element to return focus to

    document.querySelectorAll('.collection').forEach(section => {
        const tiles = Array.from(section.querySelectorAll('.tile'));
        tiles.forEach((tile, i) => {
            tile.setAttribute('aria-label', `${tile.dataset.alt}: open ${i + 1} of ${tiles.length} in ${section.dataset.group}`);
            tile.addEventListener('click', () => open(section, tiles, i, tile));
        });
    });

    // The featured painting opens at its place in its collection
    document.querySelectorAll('[data-open]').forEach(btn => {
        btn.addEventListener('click', () => {
            const tile = document.querySelector(`.tile[data-file="${CSS.escape(btn.dataset.open)}"]`);
            if (!tile) return;
            const section = tile.closest('.collection');
            const tiles = Array.from(section.querySelectorAll('.tile'));
            open(section, tiles, tiles.indexOf(tile), btn);
        });
    });

    function open(section, tiles, i, from) {
        items = tiles;
        groupName = section.dataset.group;
        opener = from;
        show(i);
        viewer.hidden = false;
        document.body.style.overflow = 'hidden';
        closeBtn.focus();
    }

    function close() {
        viewer.hidden = true;
        document.body.style.overflow = '';
        if (opener) opener.focus();
    }

    function show(i) {
        index = (i + items.length) % items.length;
        const tile = items[index];
        image.src = tile.dataset.full;
        image.alt = tile.dataset.alt;
        count.textContent = `${groupName} · ${index + 1} / ${items.length}`;
        title.textContent = tile.dataset.title;
        description.textContent = tile.dataset.description;
        // Warm the cache for the next painting
        const next = items[(index + 1) % items.length];
        if (next) new Image().src = next.dataset.full;
    }

    closeBtn.addEventListener('click', close);
    viewer.querySelector('.viewer-prev').addEventListener('click', () => show(index - 1));
    viewer.querySelector('.viewer-next').addEventListener('click', () => show(index + 1));
    viewer.addEventListener('click', (e) => {
        if (e.target === viewer || e.target.classList.contains('viewer-stage')) close();
    });

    document.addEventListener('keydown', (e) => {
        if (viewer.hidden) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowLeft') show(index - 1);
        else if (e.key === 'ArrowRight') show(index + 1);
        else if (e.key === 'Tab') {
            // Keep focus inside the viewer
            const focusable = Array.from(viewer.querySelectorAll('button'));
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    });

    // Swipe left/right to move, swipe down to close
    let startX = 0, startY = 0, tracking = false;
    viewer.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { tracking = false; return; }
        tracking = true;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
    }, { passive: true });
    viewer.addEventListener('touchend', (e) => {
        if (!tracking) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) close();
    });
}

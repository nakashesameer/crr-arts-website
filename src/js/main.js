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

    // Discourage casual saving of the paintings
    initImageProtection();

    // Gallery: collection rows + full-screen viewer (only on the gallery page)
    // Tiles are generated at build time from src/_data/artworks.json
    if (document.querySelector('.collection')) {
        initCollections();
        initViewer();
        initHeroCarousel();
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
 * Block the right-click / long-press menu and dragging on images (every page).
 * The iPhone long-press menu is turned off in styles.css. This only deters casual
 * saving. Menus on text and links keep working.
 */
function initImageProtection() {
    const PROTECTED = 'img, picture, .tile, .hero-slide';
    ['contextmenu', 'dragstart'].forEach(type => {
        document.addEventListener(type, (e) => {
            if (e.target instanceof Element && e.target.closest(PROTECTED)) e.preventDefault();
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

/**
 * Featured slideshow: one painting per collection, cross-fading every few seconds.
 * Pauses on hover, keyboard focus, a hidden tab or the pause button; never plays by
 * itself when the visitor has asked for reduced motion. Swipe or the dots move it by hand.
 */
function initHeroCarousel() {
    const carousel = document.getElementById('hero-carousel');
    if (!carousel) return;

    const slides = Array.from(carousel.querySelectorAll('.hero-slide'));
    const dots = Array.from(carousel.querySelectorAll('.hero-dot'));
    const pauseBtn = carousel.querySelector('.hero-pause');
    const groupLabel = document.getElementById('hero-group');
    const DELAY = 5000;

    let index = 0;
    let timer = null;
    let userPaused = prefersReducedMotion();
    let hovering = false;
    let focused = false;

    function show(i) {
        index = (i + slides.length) % slides.length;
        slides.forEach((slide, n) => {
            const active = n === index;
            slide.classList.toggle('is-active', active);
            slide.setAttribute('aria-hidden', String(!active));
            slide.tabIndex = active ? 0 : -1;
        });
        dots.forEach((dot, n) => {
            dot.classList.toggle('is-active', n === index);
            if (n === index) dot.setAttribute('aria-current', 'true');
            else dot.removeAttribute('aria-current');
        });
        if (groupLabel) groupLabel.textContent = slides[index].dataset.group;
    }

    function update() {
        clearInterval(timer);
        timer = null;
        const running = !userPaused && !hovering && !focused && !document.hidden;
        if (running) timer = setInterval(() => show(index + 1), DELAY);
        carousel.classList.toggle('is-paused', userPaused);
        pauseBtn.setAttribute('aria-label', userPaused ? 'Play the slideshow' : 'Pause the slideshow');
    }

    dots.forEach((dot, n) => dot.addEventListener('click', () => { show(n); update(); }));
    pauseBtn.addEventListener('click', () => { userPaused = !userPaused; update(); });

    carousel.addEventListener('mouseenter', () => { hovering = true; update(); });
    carousel.addEventListener('mouseleave', () => { hovering = false; update(); });
    carousel.addEventListener('focusin', () => { focused = true; update(); });
    carousel.addEventListener('focusout', (e) => {
        if (!carousel.contains(e.relatedTarget)) { focused = false; update(); }
    });
    document.addEventListener('visibilitychange', update);
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
        userPaused = e.matches;
        update();
    });

    // Swipe left/right on a phone
    let startX = 0, startY = 0;
    carousel.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
    }, { passive: true });
    carousel.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
            show(index + (dx < 0 ? 1 : -1));
            update();
        }
    });

    show(0);
    update();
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
        showStory(tile.dataset);
        // Warm the cache for the next painting
        const next = items[(index + 1) % items.length];
        if (next) new Image().src = next.dataset.full;
    }

    // Paintings with a story (scientists) show who they are and what they discovered
    const story = document.getElementById('viewer-story');
    const storyFields = {
        storyName: document.getElementById('story-name'),
        storyYears: document.getElementById('story-years'),
        storyKnownFor: document.getElementById('story-known'),
        storyYear: document.getElementById('story-year'),
        storyDiscovery: document.getElementById('story-discovery'),
    };
    function showStory(data) {
        const has = Boolean(data.storyName);
        viewer.classList.toggle('has-story', has);
        story.hidden = !has;
        if (!has) return;
        Object.entries(storyFields).forEach(([key, el]) => { el.textContent = data[key] || ''; });
        // Portraits of people have only a name and place: hide the empty parts
        storyFields.storyYears.hidden = !data.storyYears;
        document.getElementById('story-known-label').hidden = !data.storyKnownFor;
        storyFields.storyKnownFor.hidden = !data.storyKnownFor;
        document.getElementById('story-moment').hidden = !data.storyYear && !data.storyDiscovery;
    }

    closeBtn.addEventListener('click', close);
    viewer.querySelector('.viewer-prev').addEventListener('click', () => show(index - 1));
    viewer.querySelector('.viewer-next').addEventListener('click', () => show(index + 1));
    viewer.addEventListener('click', (e) => {
        if (e.target === viewer || e.target.classList.contains('viewer-stage') || e.target.classList.contains('viewer-body')) close();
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

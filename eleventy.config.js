import { readFileSync } from "node:fs";
import Image, { generateHTML } from "@11ty/eleventy-img";

const IMAGE_OPTIONS = {
    widths: [480, 960, 1920],
    formats: ["webp", "jpeg"],
    outputDir: "_site/img/",
    urlPath: "/img/",
};

// Artist and copyright details written into every painting's image files (EXIF; plain ASCII only).
// Other photos (certificates, exhibitions, places) are not paintings, so they are left untagged.
const ARTIST = "Chandrakant R Raut";
const PAINTINGS_OUTSIDE_GALLERY = ["teacher-1.jpg", "teacher-2.jpg"];

function copyrightExif(filename) {
    const { artworks } = JSON.parse(readFileSync("src/_data/artworks.json", "utf8"));
    const artwork = artworks.find((a) => a.filename === filename);
    if (!artwork && !PAINTINGS_OUTSIDE_GALLERY.includes(filename)) return null;

    // Inspired Works always credit the original artist and work
    const credit = artwork?.category === "masters" && artwork.story
        ? ` ${[artwork.story.name, artwork.story.subtitle].filter(Boolean).join(", ")}.`
        : "";
    return {
        Artist: ARTIST,
        Copyright: `Copyright (c) ${ARTIST}. All rights reserved.${credit} www.crrarts.com`,
    };
}

function imageOptions(filename) {
    const exif = copyrightExif(filename);
    if (!exif) return IMAGE_OPTIONS;
    return {
        ...IMAGE_OPTIONS,
        // Part of the output filename's hash, so changed details produce new files
        manualCacheKey: JSON.stringify(exif),
        transform: (sharp) => sharp.withExif({ IFD0: exif }),
    };
}

// Show title / medium / year in the lightbox caption (titles are always used as alt text)
const SHOW_CAPTIONS = false;

const escapeAttr = (value = "") =>
    String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Responsive <picture> for any image in src/images
async function image(filename, alt, sizes = "100vw", extraAttrs = {}) {
    const metadata = await Image(`src/images/${filename}`, imageOptions(filename));
    return generateHTML(metadata, { alt, sizes, loading: "lazy", decoding: "async", ...extraAttrs });
}

// Gallery tile for one entry in _data/artworks.json: a button that opens the full-screen viewer
async function artworkTile(artwork) {
    const metadata = await Image(`src/images/${artwork.filename}`, imageOptions(artwork.filename));
    const full = metadata.webp[metadata.webp.length - 1].url;
    const alt = artwork.title || "Painting by Chandrakant R Raut";
    const title = SHOW_CAPTIONS ? artwork.title || "" : "";
    const description = SHOW_CAPTIONS ? [artwork.medium, artwork.year].filter(Boolean).join(", ") : "";
    const picture = generateHTML(metadata, {
        alt,
        sizes: "(max-width: 768px) 60vw, 360px",
        loading: "lazy",
        decoding: "async",
    });

    const attrs = `data-file="${artwork.filename}" data-full="${full}" data-alt="${escapeAttr(alt)}" data-title="${escapeAttr(title)}" data-description="${escapeAttr(description)}"`;

    // A painting with a "story" (e.g. a scientist's portrait) gets a short label under the
    // tile and a story panel in the viewer. Tribal portraits and Inspired Works use just a name and
    // a "subtitle", shown on the label's second line.
    const story = artwork.story ? { ...artwork.story, years: artwork.story.years || artwork.story.subtitle } : null;
    if (!story) return `<button type="button" class="tile" ${attrs}>${picture}</button>`;

    const storyAttrs = ["name", "years", "knownFor", "year", "discovery"]
        .map((key) => `data-story-${key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${escapeAttr(story[key] || "")}"`)
        .join(" ");
    const kicker = [
        story.year ? `<span class="tile-label-year">${escapeAttr(story.year)}</span>` : "",
        escapeAttr(story.discovery || ""),
    ].filter(Boolean).join(" · ");
    return `<figure class="tile-card"><button type="button" class="tile" ${attrs} ${storyAttrs}>${picture}</button><figcaption class="tile-label">${kicker ? `<span class="tile-label-kicker">${kicker}</span>` : ""}<span class="tile-label-name">${escapeAttr(story.name)}</span>${story.years ? `<span class="tile-label-years">${escapeAttr(story.years)}</span>` : ""}</figcaption></figure>`;
}

export default function (eleventyConfig) {
    eleventyConfig.addAsyncShortcode("image", image);
    eleventyConfig.addAsyncShortcode("artworkTile", artworkTile);
    eleventyConfig.addFilter("inGroup", (artworks, id) => artworks.filter((a) => a.category === id));
    eleventyConfig.addFilter("findGroup", (groups, id) => groups.find((g) => g.id === id));
    eleventyConfig.addFilter("findArtwork", (artworks, filename) => artworks.find((a) => a.filename === filename));
    eleventyConfig.addFilter("toLocaleString", (n) => Number(n).toLocaleString("en-US"));

    // Build timestamp, used to version the service worker cache
    eleventyConfig.addGlobalData("buildTime", () => Date.now());

    // Copied as-is (images are processed on demand by the shortcodes above)
    eleventyConfig.addPassthroughCopy("src/css");
    eleventyConfig.addPassthroughCopy("src/js");
    eleventyConfig.addPassthroughCopy("src/icons");
    eleventyConfig.addPassthroughCopy("src/manifest.json");
    eleventyConfig.addPassthroughCopy("src/CNAME");
    eleventyConfig.addPassthroughCopy("src/images/*.MP4");

    return {
        dir: {
            input: "src",
            output: "_site",
        },
        templateFormats: ["njk"],
        htmlTemplateEngine: "njk",
    };
}

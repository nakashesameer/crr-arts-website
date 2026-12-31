import Image, { generateHTML } from "@11ty/eleventy-img";

const IMAGE_OPTIONS = {
    widths: [480, 960, 1920],
    formats: ["webp", "jpeg"],
    outputDir: "_site/img/",
    urlPath: "/img/",
};

// Show title / medium / year in the lightbox caption (titles are always used as alt text)
const SHOW_CAPTIONS = false;

const escapeAttr = (value = "") =>
    String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Responsive <picture> for any image in src/images
async function image(filename, alt, sizes = "100vw", extraAttrs = {}) {
    const metadata = await Image(`src/images/${filename}`, IMAGE_OPTIONS);
    return generateHTML(metadata, { alt, sizes, loading: "lazy", decoding: "async", ...extraAttrs });
}

// Gallery tile for one entry in _data/artworks.json: a button that opens the full-screen viewer
async function artworkTile(artwork) {
    const metadata = await Image(`src/images/${artwork.filename}`, IMAGE_OPTIONS);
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

    return `<button type="button" class="tile" data-file="${artwork.filename}" data-full="${full}" data-alt="${escapeAttr(alt)}" data-title="${escapeAttr(title)}" data-description="${escapeAttr(description)}">${picture}</button>`;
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

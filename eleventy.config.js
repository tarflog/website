const { isPublished } = require("./lib/published");
const fs = require("node:fs");
const path = require("node:path");

const IMAGE_CACHE = ".image-cache";
const IMAGE_PATH = "assets/gen";
const IMAGE_FORMATS = ["webp", "jpeg"];
const IMAGE_QUALITY = {
  sharpWebpOptions: { quality: 76 },
  sharpJpegOptions: { quality: 78, mozjpeg: true }
};

const CSS_BACKGROUNDS = [
  ["assets/img/hero-earth.jpg", 960],
  ["assets/img/hero-earth.jpg", 1600],
  ["assets/img/glyph-slab.jpg", 1280],
  ["assets/img/poster-reflection.jpg", 600]
];

const extensionFor = (format) => (format === "jpeg" ? "jpg" : format);

module.exports = async function (cfg) {
  const { default: eleventyImage, generateHTML } = await import("@11ty/eleventy-img");

  const prefix = process.env.PATH_PREFIX || "/";
  const urlPath = (prefix.endsWith("/") ? prefix : prefix + "/") + IMAGE_PATH + "/";

  let outputDir = "_site";
  cfg.on("eleventy.directories", (dirs) => {
    outputDir = dirs.output;
  });

  cfg.on("eleventy.before", async () => {
    for (const [src, width] of CSS_BACKGROUNDS) {
      const stem = path.basename(src, path.extname(src));
      await eleventyImage(src, {
        ...IMAGE_QUALITY,
        widths: [width],
        formats: IMAGE_FORMATS,
        outputDir: path.join(outputDir, "assets", "img"),
        urlPath: "/assets/img/",
        useCache: false,
        filenameFormat: (id, source, w, format) => `${stem}-${width}.${extensionFor(format)}`
      });
    }
  });

  cfg.on("eleventy.after", async () => {
    if (fs.existsSync(IMAGE_CACHE)) {
      await fs.promises.cp(IMAGE_CACHE, path.join(outputDir, IMAGE_PATH), { recursive: true });
    }
  });

  cfg.addAsyncShortcode("picture", async (src, alt, widths, sizes, attrs) => {
    if (!src || !fs.existsSync(src)) {
      return "";
    }
    const metadata = await eleventyImage(src, {
      ...IMAGE_QUALITY,
      widths,
      formats: IMAGE_FORMATS,
      outputDir: IMAGE_CACHE,
      urlPath
    });
    return generateHTML(metadata, Object.assign({ alt, sizes, decoding: "async" }, attrs));
  });

  cfg.addPassthroughCopy({ "assets": "assets" });
  cfg.addPassthroughCopy("CNAME");
  cfg.addFilter('assetExists', src => fs.existsSync(String(src).replace(/^\/+/, '')));

  const archiveThumb = async e => {
    const image = e.data.illustration || (e.data.plate ? e.data.file.toLowerCase() + '-plate.jpg' : null);
    if (!image) return null;
    const src = path.join('assets/fragments', image);
    if (!fs.existsSync(src)) return null;
    const metadata = await eleventyImage(src, { ...IMAGE_QUALITY, widths: [240], formats: ['webp'], outputDir: IMAGE_CACHE, urlPath });
    return metadata.webp[0].url;
  };
  cfg.addFilter('archiveThumb', archiveThumb);
  cfg.addFilter('archiveDate', d => new Date(d).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}));

  cfg.addFilter("storyTitle", e => e.data.display_title || e.data.topic || e.data.file);
  cfg.addFilter("storyExcerpt", e => {
    if (e.data.excerpt) return e.data.excerpt;
    const text = String(e.data.page.rawInput || "").replace(/<[^>]*>/g, "").replace(/\s+/g," ").trim();
    return text.length <= 160 ? text : text.slice(0,160).replace(/\s+\S*$/, "") + "…";
  });
  cfg.addFilter("otherStories", (entries, url, excluded = []) => entries.filter(e => e.url !== url && !excluded.includes(e.url)).slice(0,2));
  cfg.addFilter("publicationNeighbours", (entries, url) => {
    const i = entries.findIndex(e => e.url === url);
    return i < 0 ? {} : { older: entries[i + 1], newer: entries[i - 1] };
  });
  cfg.addFilter("inCase", (entries, c) => entries.filter(e => c.fragments.includes(e.page.fileSlug)));
  cfg.addFilter("selectedStories", (entries, ids) => ids.map(id => entries.find(e => e.page.fileSlug === id)).filter(Boolean));
  cfg.addFilter("searchIndex", async entries => Promise.all(entries.map(async e => ({url:e.url, file:e.data.file, day:Number(e.data.day), title:e.data.display_title || e.data.topic || e.data.file, text:String(e.data.page.rawInput || "").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim(), date:new Date(e.data.declassified).toISOString().slice(0,10), thumbnail:await archiveThumb(e), cases:Object.keys(e.data.cases || {}).filter(k => e.data.cases[k].fragments.includes(e.page.fileSlug))}))));
  cfg.addFilter("caseCatalog", cases => cases.map(c => ({key:c.key,title:c.catalogTitle,subject:c.subject,note:c.note || "",count:c.publishedCount,date:c.latestPublication})));
  cfg.addFilter("dayNum", (n) => String(n).padStart(4, "0"));
  cfg.addFilter("pad2", (n) => String(n).padStart(2, "0"));
  cfg.addFilter("isoDate", (d) => new Date(d).toISOString().slice(0, 10));
  cfg.addFilter("rssDate", (d) => new Date(d).toUTCString());

  cfg.addCollection("log", (api) => {
    const now = new Date();
    return api
      .getFilteredByGlob("content/log/*.md")
      .filter((p) => isPublished(p.data, now))
      .sort((a, b) => new Date(b.data.declassified) - new Date(a.data.declassified));
  });

  return {
    dir: { input: ".", includes: "_includes", output: "_site" },
    pathPrefix: process.env.PATH_PREFIX || "/",
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk"
  };
};

const fs = require("fs");
const path = require("path");
const cases = require("./cases.json");

const LOG = path.join(__dirname, "..", "content", "log");

const isDeclassified = (slug) => {
  const f = path.join(LOG, `${slug}.md`);
  if (!fs.existsSync(f)) return false;
  const raw = fs.readFileSync(f, "utf8");
  if (/^draft:\s*(true|yes|1)\s*$/mi.test(raw.split("---")[1] || "")) return false;
  const m = raw.match(/^declassified:\s*(\S+)/m);
  return m ? new Date(m[1]) <= new Date() : false;
};

module.exports = Object.entries(cases)

  .filter(([, c]) => (c.fragments || []).some(isDeclassified))
  .map(([key, c]) => {
    const dates = c.fragments.filter(isDeclassified).map(slug => {
      const raw = fs.readFileSync(path.join(LOG, `${slug}.md`), "utf8");
      return raw.match(/^declassified:\s*(\S+)/m)[1];
    }).sort();
    return { key, ...c, catalogTitle: c.topic || c.subject, publishedCount: dates.length, latestPublication: dates[dates.length - 1] };
  })
  .sort((a, b) => a.catalogTitle.localeCompare(b.catalogTitle, 'en'));

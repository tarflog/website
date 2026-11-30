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
  .map(([key, c]) => ({ key, ...c }));

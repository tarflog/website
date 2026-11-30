const isPublished = (data, now = new Date()) => {
  const date = new Date(data.declassified);
  return !data.draft && Number.isFinite(date.getTime()) && date <= now;
};
module.exports = { isPublished };

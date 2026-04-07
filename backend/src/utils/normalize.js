// CommonJS
exports.normalizeVN = (s = "") =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // bỏ dấu
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

// Dessin d'un QR code (matrice de modules) dans un PDF : fonction pure. matrix = { size, get(row, col) -> boolean }
exports.drawQr = (pdf, matrix, x, y, size, quiet = 2) => {
  const n = matrix.size, cell = size / (n + 2 * quiet);
  pdf.rect(x, y, size, size, { fill: [1, 1, 1], stroke: false });
  for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!matrix.get(r, c)) { c++; continue; } let e = c; while (e < n && matrix.get(r, e)) e++; pdf.rect(x + (c + quiet) * cell, y + (r + quiet) * cell, (e - c) * cell, cell, { fill: [0, 0, 0], stroke: false }); c = e; } }
};

const fs = require('fs/promises');
const pdf = require('pdf-parse');

async function extractPDFTextFromBuffer(buffer) {
  if (!buffer) {
    throw new Error('PDF buffer missing.');
  }

  const data = await pdf(buffer);
  return (data.text || '').replace(/\s+\n/g, '\n').trim();
}

async function extractPDFTextFromFile(filePath) {
  const buffer = await fs.readFile(filePath);
  return extractPDFTextFromBuffer(buffer);
}

module.exports = {
  extractPDFTextFromBuffer,
  extractPDFTextFromFile
};

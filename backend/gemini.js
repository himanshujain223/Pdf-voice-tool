require('dotenv').config();

const { GoogleGenerativeAI } = require('@google/generative-ai');

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const CHUNK_SIZE = 10000;
const MAX_RETRIES_PER_MODEL = 3;
const FALLBACK_MODELS = [
  DEFAULT_MODEL,
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-pro'
];

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY. Add it to the .env file before processing PDFs.');
  }

  return new GoogleGenerativeAI(apiKey);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorMessage(error) {
  return error && error.message ? error.message : 'Unknown Gemini error.';
}

function isMissingModelError(message) {
  return (
    message.includes('404') ||
    message.includes('not found') ||
    message.includes('not supported for generateContent')
  );
}

function isRetryableCapacityError(message) {
  return (
    message.includes('503') ||
    message.includes('429') ||
    message.includes('high demand') ||
    message.includes('Service Unavailable') ||
    message.includes('temporarily unavailable') ||
    message.includes('rate limit')
  );
}

function splitTextIntoChunks(text, chunkSize = CHUNK_SIZE) {
  const cleanText = text.replace(/\r/g, '').trim();
  const paragraphs = cleanText.split(/\n{2,}/).filter(Boolean);
  const chunks = [];
  let currentChunk = '';

  for (const paragraph of paragraphs) {
    const nextParagraph = paragraph.trim();

    if (!nextParagraph) {
      continue;
    }

    if ((currentChunk + '\n\n' + nextParagraph).length <= chunkSize) {
      currentChunk = currentChunk ? `${currentChunk}\n\n${nextParagraph}` : nextParagraph;
      continue;
    }

    if (currentChunk) {
      chunks.push(currentChunk);
      currentChunk = '';
    }

    if (nextParagraph.length <= chunkSize) {
      currentChunk = nextParagraph;
      continue;
    }

    for (let index = 0; index < nextParagraph.length; index += chunkSize) {
      chunks.push(nextParagraph.slice(index, index + chunkSize));
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks.length > 0 ? chunks : [cleanText];
}

function buildChunkPrompt(chunkText, chunkIndex, totalChunks) {
  return [
    'You are reading one part of a larger PDF and creating detailed study notes.',
    `This is chunk ${chunkIndex} of ${totalChunks}.`,
    'Your job is to preserve important information, not over-compress it.',
    'Write plain text only.',
    'Keep headings when visible or infer sensible section labels.',
    'Include:',
    '1. Main topic of this chunk.',
    '2. All important concepts, definitions, arguments, processes, and examples.',
    '3. Important lists, steps, contrasts, or comparisons.',
    '4. Key facts or numbers if present.',
    '5. Short explanations in simple language.',
    'Do not write a tiny summary. Make these notes substantial and information-dense.',
    '',
    'PDF chunk:',
    chunkText
  ].join('\n');
}

function buildFinalPrompt(chunkNotes, totalChunks, sourceLength) {
  const targetWords = sourceLength > 90000 ? '2200-3500' : sourceLength > 45000 ? '1400-2600' : '900-1800';

  return [
    'You are combining detailed notes from all chunks of a PDF into one final explanation.',
    'Create a comprehensive, voice-friendly explanation that keeps the important material.',
    `Aim for approximately ${targetWords} words unless the content clearly needs a little more.`,
    `The original PDF was split into ${totalChunks} chunks because it was too large for one request.`,
    'Requirements:',
    '1. Start with a short overview.',
    '2. Organize the rest with clear section headings.',
    '3. Cover every major topic from the chunk notes.',
    '4. Explain ideas in simple language without losing important detail.',
    '5. Preserve important distinctions, steps, examples, and conclusions.',
    '6. End with a recap of the biggest takeaways.',
    'Do not say that some details were omitted unless they truly were.',
    '',
    'Chunk notes:',
    chunkNotes
  ].join('\n');
}

async function generateText(genAI, prompt) {
  const uniqueModels = [...new Set(FALLBACK_MODELS.filter(Boolean))];
  let lastError;

  for (const modelName of uniqueModels) {
    const model = genAI.getGenerativeModel({ model: modelName });

    for (let attempt = 1; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text().trim();

        if (!text) {
          throw new Error('The AI response was empty.');
        }

        return {
          text,
          model: modelName
        };
      } catch (error) {
        lastError = error;

        const message = getErrorMessage(error);

        if (isMissingModelError(message)) {
          break;
        }

        if (isRetryableCapacityError(message) && attempt < MAX_RETRIES_PER_MODEL) {
          const backoffMs = 1500 * attempt;
          await wait(backoffMs);
          continue;
        }

        if (isRetryableCapacityError(message)) {
          break;
        }

        throw new Error(`Failed to generate the explanation. ${message}`);
      }
    }
  }

  const detail = getErrorMessage(lastError);

  if (isRetryableCapacityError(detail)) {
    throw new Error('Gemini is under heavy load right now. Please try again in a moment.');
  }

  throw new Error(`Failed to generate the explanation. ${detail}`);
}

async function summarizePDF(pdfText) {
  const genAI = getClient();
  const chunks = splitTextIntoChunks(pdfText);
  const chunkNotes = [];
  const modelsUsed = [];

  for (let index = 0; index < chunks.length; index += 1) {
    const prompt = buildChunkPrompt(chunks[index], index + 1, chunks.length);
    const result = await generateText(genAI, prompt);

    chunkNotes.push(
      [
        `Chunk ${index + 1} notes:`,
        result.text
      ].join('\n')
    );
    modelsUsed.push(result.model);
  }

  const finalPrompt = buildFinalPrompt(chunkNotes.join('\n\n'), chunks.length, pdfText.length);
  const finalResult = await generateText(genAI, finalPrompt);
  modelsUsed.push(finalResult.model);

  return {
    text: finalResult.text,
    model: [...new Set(modelsUsed)].join(', '),
    chunkCount: chunks.length
  };
}

module.exports = {
  summarizePDF
};

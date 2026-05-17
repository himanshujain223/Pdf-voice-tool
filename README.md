# PDF Voice Explainer

Small Electron desktop app that:

- reads text from a PDF
- asks Gemini to explain it in simple voice-friendly language
- plays the explanation using browser speech synthesis

## Setup

1. Copy `.env.example` to `.env`
2. Put your Gemini API key in `GEMINI_API_KEY`
3. Run `npm start`

## Notes

- The app expects text-based PDFs. Scanned image PDFs will need OCR first.
- Default model is `gemini-2.5-flash`.
- If the selected Gemini model is unavailable for your account, change `GEMINI_MODEL` in `.env`.

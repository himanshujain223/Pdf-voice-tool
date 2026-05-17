const pdfInput = document.getElementById('pdfFile');
const processBtn = document.getElementById('processBtn');
const speakBtn = document.getElementById('speakBtn');
const stopBtn = document.getElementById('stopBtn');
const output = document.getElementById('output');
const statusEl = document.getElementById('status');
const detailsEl = document.getElementById('details');

let finalText = '';
let utterance;
let isProcessing = false;

function setStatus(message, tone = 'neutral') {
  statusEl.textContent = message;
  statusEl.dataset.tone = tone;
}

function setProcessingState(nextState) {
  isProcessing = nextState;
  processBtn.disabled = nextState;
  pdfInput.disabled = nextState;
  speakBtn.disabled = nextState || !finalText;
}

function stopVoice() {
  speechSynthesis.cancel();
}

processBtn.addEventListener('click', async () => {
  const file = pdfInput.files[0];

  if (!file) {
    setStatus('Choose a PDF file first.', 'error');
    return;
  }

  if (file.size === 0) {
    setStatus('The selected PDF is empty.', 'error');
    return;
  }

  try {
    setProcessingState(true);
    stopVoice();
    output.value = '';
    finalText = '';
    detailsEl.textContent = '';

    setStatus('Reading and explaining the PDF...', 'working');

    const arrayBuffer = await file.arrayBuffer();
    const bytes = Array.from(new Uint8Array(arrayBuffer));
    const result = await window.pdfVoiceTool.processPdf({
      fileName: file.name,
      bytes
    });

    finalText = result.text;
    output.value = result.text;
    speakBtn.disabled = false;

    const approxWords = result.text.trim().split(/\s+/).filter(Boolean).length;
    detailsEl.textContent = `${result.meta.fileName} | Chunks: ${result.meta.chunkCount} | Model: ${result.meta.model} | Source chars: ${result.meta.sourceLength} | Output words: ${approxWords}`;
    setStatus('Explanation ready.', 'success');
  } catch (error) {
    const message = error && error.message ? error.message : 'Unknown error occurred.';
    setStatus(message, 'error');
    output.value = '';
  } finally {
    setProcessingState(false);
  }
});

speakBtn.addEventListener('click', () => {
  if (!finalText) {
    setStatus('There is no generated explanation to speak yet.', 'error');
    return;
  }

  stopVoice();

  utterance = new SpeechSynthesisUtterance(finalText);
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.volume = 1;

  utterance.onstart = () => setStatus('Playing narration...', 'working');
  utterance.onend = () => setStatus('Narration finished.', 'success');
  utterance.onerror = () => setStatus('Speech playback failed in this environment.', 'error');

  speechSynthesis.speak(utterance);
});

stopBtn.addEventListener('click', () => {
  stopVoice();
  setStatus('Narration stopped.', 'neutral');
});

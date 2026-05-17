const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { extractPDFTextFromBuffer } = require('./backend/pdfReader');
const { summarizePDF } = require('./backend/gemini');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 960,
    minHeight: 700,
    backgroundColor: '#f5efe4',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

ipcMain.handle('process-pdf', async (_event, payload) => {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Could not read the selected PDF payload.');
  }

  const { fileName, bytes, arrayBuffer } = payload;

  let pdfBuffer;

  if (arrayBuffer instanceof ArrayBuffer) {
    pdfBuffer = Buffer.from(arrayBuffer);
  } else if (ArrayBuffer.isView(arrayBuffer)) {
    pdfBuffer = Buffer.from(arrayBuffer.buffer);
  } else if (Array.isArray(bytes) && bytes.length > 0) {
    pdfBuffer = Buffer.from(bytes);
  }

  if (!pdfBuffer || pdfBuffer.length === 0) {
    throw new Error('Could not read the selected PDF file.');
  }

  const pdfText = await extractPDFTextFromBuffer(pdfBuffer);

  if (!pdfText || pdfText.trim().length < 40) {
    throw new Error('The selected PDF did not contain enough readable text.');
  }

  const result = await summarizePDF(pdfText);

  return {
    text: result.text,
    meta: {
      model: result.model,
      sourceLength: pdfText.length,
      fileName: fileName || 'Selected PDF',
      chunkCount: result.chunkCount || 1
    }
  };
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { analyzeSpec } = require('./build/index.js');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'src/favicon.ico')
  });

  // Load the Angular app
  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:4200');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist/angular-app/browser/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  // IPC handler for spec validation
  ipcMain.handle('validate-spec', async (_event, content) => {
    try {
      const result = await analyzeSpec(content);
      const response = {
        success: true,
        specType: result.specType,
        diagnostics: result.diagnostics,
        uiModel: result.uiModel,
        raw: result.raw
      };
      return response;
    } catch (error) {
      console.error('Validation error:', error);
      return {
        success: false,
        error: error?.message
      };
    }
  });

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

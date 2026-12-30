// Starts the real app, pointed at a temporary Desktop so a test can never touch yours.
const { app } = require('electron');

app.setPath('desktop', process.env.SWEEPIE_TEST_DESKTOP);
app.setPath('userData', process.env.SWEEPIE_TEST_USER_DATA);
require('../../dist-electron/main/index.js');

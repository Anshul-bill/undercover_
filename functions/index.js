const admin = require('firebase-admin');
admin.initializeApp();

const { onCall } = require('firebase-functions/v2/https');
const { initializeGameHandler } = require('./handlers/initializeGame.js');
const { tallyAndProceedHandler } = require('./handlers/tallyAndProceed.js');
const { checkWinAndAdvanceHandler } = require('./handlers/checkWinAndAdvance.js');

exports.initializeGame = onCall({ region: 'asia-southeast1' }, initializeGameHandler);
exports.tallyAndProceed = onCall({ region: 'asia-southeast1' }, tallyAndProceedHandler);
exports.checkWinAndAdvance = onCall({ region: 'asia-southeast1' }, checkWinAndAdvanceHandler);

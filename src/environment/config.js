export default {
  botName: 'TheiaBot',
  prefix: '.',

  ownerNumber: ['6287760363490', '6283175202307', '6289514701687'],

  pairingNumber: '6283872712735', // '6283879462232',

  sessionPath: './sessions',
  dbPath: './data/database.db',

  authBackend: 'sqlite',
  sessionId: 'default',

  // 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal'
  logLevel: 'fatal',

  timezone: 'Asia/Jakarta',
  respondToSelf: false,
  ignoreBots: false,
  autoread: true,

  // 'all' | 'group' | 'private'
  respondScope: 'group',
};

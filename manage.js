const { execSync } = require('child_process');
const path = require('path');

// === CONFIGURATION ===
const EC2_HOST = '18.217.32.52'; // Your EC2 IP
const EC2_USER = 'ubuntu';
const SSH_KEY = path.join(__dirname, 'keys', 'TxSmartAMS.pem'); // Path to PEM file

// === UTILS ===
function run(command) {
  console.log(`> ${command}`);
  try {
    execSync(command, { stdio: 'inherit' });
  } catch (err) {
    console.error('\n❌ Command failed!');
    console.error('Exit Code:', err.status);
    process.exit(1);
  }
}

// === MAIN ===
const [ , , action, appName ] = process.argv;

if (!['stop', 'restart', 'logs', 'delete', 'list'].includes(action)) {
  console.error(`❌ Invalid action. Use: stop | restart | logs | delete | list`);
  process.exit(1);
}

if (!appName && action !== 'list') {
  console.error('❌ Usage: node manage.js <action> <app-name>');
  process.exit(1);
}

let remoteCommand = '';

switch (action) {
  case 'stop':
    remoteCommand = `pm2 stop ${appName}`;
    break;
  case 'restart':
    remoteCommand = `pm2 restart ${appName}`;
    break;
  case 'logs':
    remoteCommand = `pm2 logs ${appName}`;
    break;
  case 'delete':
    remoteCommand = `pm2 delete ${appName}`;
    break;
  case 'list':
    remoteCommand = `pm2 list`;
    break;
}

run(`ssh -i "${SSH_KEY}" ${EC2_USER}@${EC2_HOST} "${remoteCommand}"`);

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip');

// === CONFIGURATION ===
const EC2_HOST = '18.217.32.52'; // your EC2 IP
const EC2_USER = 'ubuntu';
const SSH_KEY = path.join(__dirname, 'keys', 'TxSmartAMS.pem');
const REMOTE_PATH = '/home/ubuntu/apps'; // folder on EC2

const PORT_MAP = {
  'main-app': 4202,
  'admin-app': 4203,
  'client-dashboard': 4202,
};

// === UTILS ===
function run(command) {
  console.log(`> ${command}`);
  try {
    execSync(command, { stdio: 'inherit' });
  } catch (err) {
    console.error('\n❌ Command failed!');
    console.error('Exit Code:', err.status);
    console.error('STDOUT:', err.stdout?.toString());
    console.error('STDERR:', err.stderr?.toString());
    process.exit(1);
  }
}

function getAppDistPath(appName) {
  const possiblePaths = [
    path.join(__dirname, 'apps', appName, 'dist'),
    path.join(__dirname, 'dist', 'apps', appName),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }
  console.error(`❌ Build output not found in any of: ${possiblePaths.join(', ')}`);
  process.exit(1);
}

function zipDirectory(sourcePath, outPath) {
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  const zip = new AdmZip();
  zip.addLocalFolder(sourcePath);
  zip.writeZip(outPath);
  console.log(`📦 Zipped to ${outPath}`);
}

// === MAIN DEPLOY FUNCTION ===
function deploy(appName) {
  const port = PORT_MAP[appName];
  if (!port) {
    console.error(`❌ No port defined for app "${appName}". Add it to PORT_MAP.`);
    process.exit(1);
  }

  console.log(`🚧 Building "${appName}"...`);
  run(`npx nx build ${appName}`); // Uncomment if you want to build here

  const distPath = getAppDistPath(appName);
  const zipPath = path.join(__dirname, `${appName}.zip`);

  console.log(`📦 Zipping "${appName}"...`);
  zipDirectory(distPath, zipPath);

  console.log(`📤 Uploading to EC2...`);
  run(`scp -i "${SSH_KEY}" "${zipPath}" ${EC2_USER}@${EC2_HOST}:/tmp/${appName}.zip`);
  fs.unlinkSync(zipPath); // optional cleanup

  const remoteBootstrapCommands = `
    sudo apt-get update -y &&
    which unzip >/dev/null 2>&1 || sudo apt-get install unzip -y &&
    which curl >/dev/null 2>&1 || sudo apt-get install curl -y &&
    which node >/dev/null 2>&1 || (
      curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - &&
      sudo apt-get install -y nodejs
    ) &&
    which pm2 >/dev/null 2>&1 || sudo npm install -g pm2
  `.replace(/\n/g, ' ');

  const remoteCommands = `
    ${remoteBootstrapCommands} &&
    mkdir -p ${REMOTE_PATH}/${appName} &&
    unzip -o /tmp/${appName}.zip -d ${REMOTE_PATH}/${appName} &&
    rm /tmp/${appName}.zip &&
    cd ${REMOTE_PATH}/${appName} &&
    (pm2 delete ${appName} || true) &&
    pm2 serve . ${port} --name ${appName} --spa &&
    pm2 save
  `.replace(/\n/g, ' ');

  console.log(`🚀 Deploying on EC2...`);
  run(`ssh -i "${SSH_KEY}" ${EC2_USER}@${EC2_HOST} "${remoteCommands}"`);

  console.log(`✅ Deployment complete!`);
  console.log(`🌐 Visit: http://${EC2_HOST}:${port}`);
}

// === ENTRY POINT ===
const appName = process.argv[2];
if (!appName) {
  console.error('❌ Usage: node deploy.js <app-name>');
  process.exit(1);
}

deploy(appName);

const fs = require('fs');
const path = require('path');

// Try to use sharp if available, otherwise fall back to manual copy
let sharp;
try {
  sharp = require('sharp');
} catch (e) {
  console.log('sharp not available, will copy original file');
}

const logoPath = path.join(__dirname, '..', 'assets', 'logo.png');
const sizes = [
  { folder: 'mipmap-mdpi', size: 48 },
  { folder: 'mipmap-hdpi', size: 72 },
  { folder: 'mipmap-xhdpi', size: 96 },
  { folder: 'mipmap-xxhdpi', size: 144 },
  { folder: 'mipmap-xxxhdpi', size: 192 }
];

async function resizeIcons() {
  if (!fs.existsSync(logoPath)) {
    console.error(`Logo file not found: ${logoPath}`);
    process.exit(1);
  }

  for (const { folder, size } of sizes) {
    const mipmapPath = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res', folder);
    
    if (!fs.existsSync(mipmapPath)) {
      console.log(`Creating directory: ${mipmapPath}`);
      fs.mkdirSync(mipmapPath, { recursive: true });
    }

    const launcherPath = path.join(mipmapPath, 'ic_launcher.png');
    const launcherRoundPath = path.join(mipmapPath, 'ic_launcher_round.png');

    if (sharp) {
      try {
        // Resize and save ic_launcher.png
        await sharp(logoPath)
          .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toFile(launcherPath);
        console.log(`Created ${launcherPath} (${size}x${size})`);

        // Create round version (same as regular for now, Android will apply mask)
        await sharp(logoPath)
          .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toFile(launcherRoundPath);
        console.log(`Created ${launcherRoundPath} (${size}x${size})`);
      } catch (error) {
        console.error(`Error processing ${folder}:`, error.message);
        // Fallback: copy original file
        fs.copyFileSync(logoPath, launcherPath);
        fs.copyFileSync(logoPath, launcherRoundPath);
        console.log(`Copied original logo to ${folder} (manual resize recommended)`);
      }
    } else {
      // Fallback: copy original file
      fs.copyFileSync(logoPath, launcherPath);
      fs.copyFileSync(logoPath, launcherRoundPath);
      console.log(`Copied original logo to ${folder} (install sharp for automatic resizing: npm install sharp)`);
    }
  }
  
  console.log('\nIcon generation complete!');
  if (!sharp) {
    console.log('Note: Original logo was copied. For proper sizing, install sharp: npm install sharp');
  }
}

resizeIcons().catch(console.error);

const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

app.use(express.json());

const videoExtensions = ['.mp4', '.mov', '.mkv', '.webm'];

const publicDir = path.join(__dirname, 'public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
  console.log('Created public folder at:', publicDir);
}

const moviesDir = path.join(publicDir, 'WebTV Setlist');
if (!fs.existsSync(moviesDir)) {
  fs.mkdirSync(moviesDir, { recursive: true });
  console.log('Created WebTV Setlist folder at:', moviesDir);
}

const bgDir = path.join(publicDir, 'WebTV Background');
if (!fs.existsSync(bgDir)) {
  fs.mkdirSync(bgDir, { recursive: true });
  console.log('Created WebTV Background folder at:', bgDir);
}

const captionDir = path.join(publicDir, 'WebTV Caption');
if (!fs.existsSync(captionDir)) {
  fs.mkdirSync(captionDir, { recursive: true });
  console.log('Created WebTV Caption folder at:', captionDir);
}

const captionFile = path.join(captionDir, 'WebTVCaption.json');

app.use(express.static(publicDir));

function convertSrtToVtt(srtContent) {
  let vtt = "WEBVTT\n\n";
  vtt += srtContent
    .replace(/\r\n/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return vtt;
}

function ensureAllVtt(dir) {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    if (file.toLowerCase().endsWith('.srt')) {
      const baseName = file.replace(/\.srt$/i, '');
      const vttFile = baseName + '.vtt';
      const vttPath = path.join(dir, vttFile);
      const srtPath = path.join(dir, file);

      if (!fs.existsSync(vttPath)) {
        const srtContent = fs.readFileSync(srtPath, 'utf8');
        const vttContent = convertSrtToVtt(srtContent);
        fs.writeFileSync(vttPath, vttContent, 'utf8');
      }
    }
  });
}

function getMoviesRecursive(dir, relativeTitle = '') {
  ensureAllVtt(dir);

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  let files = [];
  let subs = [];
  let children = [];

  entries.forEach(entry => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      children.push(getMoviesRecursive(fullPath, entry.name));
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (videoExtensions.includes(ext)) {
        files.push(entry.name);
      } else if (ext === '.vtt') {
        subs.push(entry.name);
      }
    }
  });

  return {
    title: relativeTitle || path.basename(dir),
    files,
    subs,
    children
  };
}

function getMovies() {
  return fs.readdirSync(moviesDir)
    .map(title => getMoviesRecursive(path.join(moviesDir, title), title));
}

app.get('/movies', (req, res) => {
  res.json(getMovies());
});

app.get('/background', (req, res) => {
  try {
    const files = fs.readdirSync(bgDir);
    const supportedExt = ['.jpg', '.jpeg', '.png', '.bmp', '.webp'];
    const images = files.filter(file =>
      supportedExt.includes(path.extname(file).toLowerCase())
    );

    if (images.length === 0) {
      return res.status(404).json({ error: 'No background images found' });
    }

    const randomImage = images[Math.floor(Math.random() * images.length)];
    res.json({ image: `/WebTV Background/${randomImage}` });
  } catch (err) {
    res.status(500).json({ error: 'Unable to read background directory' });
  }
});

app.get('/caption-style', (req, res) => {
  try {
    if (!fs.existsSync(captionFile)) {
      return res.json({}); // return empty object
    }
    const data = fs.readFileSync(captionFile, 'utf8');
    res.json(JSON.parse(data));
  } catch (err) {
    res.status(500).json({ error: 'Failed to load caption style' });
  }
});

app.post('/caption-style', (req, res) => {
  try {
    fs.writeFileSync(captionFile, JSON.stringify(req.body, null, 2));
    res.json({ status: "ok" });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save caption style' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
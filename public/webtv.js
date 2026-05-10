let player = document.getElementById('player');
let subtitleTracks = [];

let folderStack = [];
let subtitleSettings = null;

async function loadSubtitleSettings() {
  try {
    const res = await fetch('/caption-style');
    if (!res.ok) return;
    subtitleSettings = await res.json();
  } catch (e) {
    subtitleSettings = null;
  }
}

function buildSubtitleDataFromTrack(track) {
  return {
    color: track.color,
    size: track.size,
    bgColor: track.bgColor,
    bgOpacity: track.bgOpacity,
    fontFamily: track.fontFamily,
    visible: track.visible
  };
}

async function saveSubtitleSettings() {
  if (!subtitleTracks.length) return;

  let existing = {};
  try {
    const res = await fetch('/caption-style');
    if (res.ok) existing = await res.json();
  } catch (e) {
    existing = {};
  }

  if (subtitleTracks.length === 1) {
    existing.subtitle = buildSubtitleDataFromTrack(subtitleTracks[0]);
  }

  if (subtitleTracks.length >= 2) {
    existing.subtitle1 = buildSubtitleDataFromTrack(subtitleTracks[0]);
    existing.subtitle2 = buildSubtitleDataFromTrack(subtitleTracks[1]);
  }

  try {
    await fetch('/caption-style', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(existing, null, 2)
    });
  } catch (e) {}

  subtitleSettings = existing;
}


function applySubtitleSettingsToTracks() {
  if (!subtitleSettings || !subtitleTracks.length) return;

  if (subtitleTracks.length === 1 && subtitleSettings.subtitle) {
    Object.assign(subtitleTracks[0], subtitleSettings.subtitle);
  }

  if (subtitleTracks.length >= 2) {
    if (subtitleSettings.subtitle1) {
      Object.assign(subtitleTracks[0], subtitleSettings.subtitle1);
    }
    if (subtitleSettings.subtitle2) {
      Object.assign(subtitleTracks[1], subtitleSettings.subtitle2);
    }
  }
}

async function loadCarousel() {
  const res = await fetch('/movies');
  const movies = await res.json();
  const carousel = document.getElementById('carousel');
  carousel.innerHTML = '';

  movies.forEach(movie => {
    let folderBtn = document.createElement('div');
    folderBtn.className = 'carouselBtn';
    folderBtn.innerText = movie.title;
    folderBtn.onclick = () => {
      history.pushState({ path: movie.title }, "", "#/" + movie.title);
      expandFolder(movie, movie.title);
    };
    carousel.appendChild(folderBtn);
  });

  folderStack = [];
}

function expandFolder(movie, fullPath) {
  if (!folderStack.includes(fullPath)) {
    folderStack.push(fullPath);
  }

  const carousel = document.getElementById('carousel');
  carousel.innerHTML = '';

  if (movie.files && movie.files.length > 0) {
    movie.files.forEach(file => {
      const fileNameNoExt = file.replace(/\.[^/.]+$/, "");

      let videoBtn = document.createElement('div');
      videoBtn.className = 'carouselBtn';
      videoBtn.innerText = fileNameNoExt;

      videoBtn.onclick = () => {
        history.pushState(
          { path: fullPath, file: fileNameNoExt },
          "",
          "#/" + fullPath + "/" + fileNameNoExt
        );
        loadMovie(fullPath, file);
      };

      carousel.appendChild(videoBtn);
    });
  }

  if (movie.children && movie.children.length > 0) {
    movie.children.forEach(child => {
      let childBtn = document.createElement('div');
      childBtn.className = 'carouselBtn';
      childBtn.innerText = child.title;

      childBtn.onclick = () => {
        const newPath = `${fullPath}/${child.title}`;
        history.pushState({ path: newPath }, "", "#/" + newPath);
        expandFolder(child, newPath);
      };

      carousel.appendChild(childBtn);
    });
  }
}

async function loadMovie(fullPath, file) {
  document.getElementById('videoContainer').style.display = 'block';
  player.style.display = 'block';
  document.getElementById('videoControls').style.display = 'block';

  player.src = `/WebTV Setlist/${fullPath}/${file}`;

  subtitleTracks = [];
  document.querySelectorAll('.subtitle').forEach(el => el.remove());

  const res = await fetch('/movies');
  const movies = await res.json();

  function findMovieByPath(movies, pathParts) {
    if (pathParts.length === 0) return null;
    const [head, ...rest] = pathParts;
    for (let m of movies) {
      if (m.title === head) {
        if (rest.length === 0) return m;
        if (m.children) return findMovieByPath(m.children, rest);
      }
    }
    return null;
  }

  const movie = findMovieByPath(movies, fullPath.split('/'));

  if (movie && movie.subs) {
    for (let sub of movie.subs) {
      const cues = await parseVTT(`/WebTV Setlist/${fullPath}/${sub}`);
      subtitleTracks.push({
        file: sub.replace(/\.vtt$/i, ''),
        cues,
        color: "#ffffff",
        size: 24,
        visible: false,
        bgColor: "#000000",
        bgOpacity: 0,
        fontFamily: "Segoe UI"
      });
    }
    subtitleTracks.sort((a, b) => a.file.localeCompare(b.file));
    renderSubtitleContainers();
  }
}

async function parseVTT(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const text = await res.text();
    const pattern = /(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})\s([\s\S]*?)(?=\n\n|\r\n\r\n|$)/g;
    let cues = [];
    let match;
    while ((match = pattern.exec(text)) !== null) {
      cues.push({
        start: toSeconds(match[1]),
        end: toSeconds(match[2]),
        text: match[3].trim()
      });
    }
    return cues;
  } catch {
    return [];
  }
}

function toSeconds(ts) {
  const [h, m, s] = ts.split(':');
  return parseInt(h) * 3600 + parseInt(m) * 60 + parseFloat(s);
}

function renderSubtitleContainers() {
  const container = document.getElementById('videoContainer');

  container.querySelectorAll('.subtitle-wrapper, .subtitle').forEach(el => el.remove());

  const wrapper = document.createElement('div');
  wrapper.className = 'subtitle-wrapper';
  container.appendChild(wrapper);

  subtitleTracks.forEach((track, i) => {
    const div = document.createElement('div');
    div.id = `subtitle${i}`;
    div.className = 'subtitle';
    wrapper.appendChild(div);
  });
}

const FONT_MAP = {
  "Serif Proportional": "Times New Roman",
  "Serif Monospace": "Courier New",
  "Sans Proportional": "Segoe UI",
  "Sans Monospace": "Consolas",
  "Classical Serif": "Georgia",
  "Handwriting": "Comic Sans MS",
  "Modern Sans": "Arial",
  "Clean Sans": "Verdana",
  "UI Sans": "Tahoma",
  "Soft Sans": "Calibri",
  "Book Serif": "Cambria",
  "Trebuchet": "Trebuchet MS",
  "Roboto": "Roboto"
};

player.addEventListener('timeupdate', () => {
  const t = player.currentTime;

  subtitleTracks.forEach((track, i) => {
    const el = document.getElementById(`subtitle${i}`);
    if (!el) return;

    const text = (getCueText(track.cues, t) || '').trim();

    if (track.visible && text !== "") {
      el.innerHTML = `<span class="subtitle-bg">${text}</span>`;
      el.style.display = "block";
    } else {
      el.innerHTML = "";
      el.style.display = "none";
    }

    el.style.fontSize = track.size + 'px';
    el.style.color = track.color;
    el.style.fontFamily = FONT_MAP[track.fontFamily] || "";

    const bg = el.querySelector(".subtitle-bg");
    if (bg) {
      const rgb = hexToRgb(track.bgColor);
      bg.style.backgroundColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${track.bgOpacity})`;
    }
  });
});

function getCueText(cues, time) {
  for (let cue of cues) {
    if (time >= cue.start && time <= cue.end) return cue.text;
  }
  return '';
}

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  const bigint = parseInt(hex, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

function showSubtitleOverlay() {
  const overlay = document.getElementById('subtitleOverlay');
  overlay.innerHTML = '';

  applySubtitleSettingsToTracks();

  subtitleTracks.forEach((track, i) => {
    overlay.innerHTML += `
      <button id="toggle${i}">${track.file}</button><br>

      <span>Font family:</span><br>
      <select id="fontFamily${i}" class="font-family-select">

      <option value="" disabled selected hidden></option>

      <option value="Serif Proportional">Serif Proportional</option>
      <option value="Serif Monospace">Serif Monospace</option>
      <option value="Sans Proportional">Sans Proportional</option>
      <option value="Sans Monospace">Sans Monospace</option>
      <option value="Classical Serif">Classical Serif</option>
      <option value="Handwriting">Handwriting</option>
      <option value="Modern Sans">Modern Sans</option>
      <option value="Clean Sans">Clean Sans</option>
      <option value="UI Sans">UI Sans</option>
      <option value="Soft Sans">Soft Sans</option>
      <option value="Book Serif">Book Serif</option>
      <option value="Trebuchet">Trebuchet</option>
      <option value="Roboto">Roboto</option>

      </select><br><br>

      <span>Font color:</span><br>
      <input id="color${i}" type="color" value="${track.color}"><br>

      <span>Font size:</span><br>
      <input id="size${i}" type="range" min="14" max="72" value="${track.size}"><br>

      <span>Background color:</span><br>
      <input id="bgColor${i}" type="color" value="${track.bgColor}"><br>

      <span>Background opacity:</span><br>
      <input id="bgOpacity${i}" type="range" min="0" max="1" step="0.05" value="${track.bgOpacity}"><br><br>
    `;
  });

  overlay.innerHTML += `<button onclick="closeSubtitleOverlay()">Close</button>`;
  overlay.style.display = 'block';

  subtitleTracks.forEach((track, i) => {
    document.getElementById(`toggle${i}`).onclick = () => {
      track.visible = !track.visible;
      saveSubtitleSettings();
    };

    const fontSel = document.getElementById(`fontFamily${i}`);
    const colorInput = document.getElementById(`color${i}`);
    const sizeInput = document.getElementById(`size${i}`);
    const bgColorInput = document.getElementById(`bgColor${i}`);
    const bgOpacityInput = document.getElementById(`bgOpacity${i}`);

    if (track.fontFamily) {
      fontSel.value = track.fontFamily;
    }

    fontSel.oninput = (e) => {
      track.fontFamily = e.target.value;
      saveSubtitleSettings();
    };

    colorInput.oninput = (e) => {
      track.color = e.target.value;
      saveSubtitleSettings();
    };

    sizeInput.oninput = (e) => {
      track.size = parseInt(e.target.value, 10);
      saveSubtitleSettings();
    };

    bgColorInput.oninput = (e) => {
      track.bgColor = e.target.value;
      saveSubtitleSettings();
    };

    bgOpacityInput.oninput = (e) => {
      track.bgOpacity = parseFloat(e.target.value);
      saveSubtitleSettings();
    };
  });
}

function closeSubtitleOverlay() {
  document.getElementById('subtitleOverlay').style.display = 'none';
}

function enterFullscreen() {
  const container = document.getElementById('videoContainer');
  if (container.requestFullscreen) container.requestFullscreen();
  else if (container.webkitRequestFullscreen) container.webkitRequestFullscreen();
  else if (container.msRequestFullscreen) container.msRequestFullscreen();
}

function setRandomBackground() {
  fetch('/background')
    .then(res => res.json())
    .then(data => {
      if (data.image) {
        document.body.style.backgroundImage = `url('${data.image}')`;
      }
    });
}

function scheduleBackgroundChange() {
  const randomMinutes = Math.floor(Math.random() * 11);
  const randomMs = randomMinutes * 60 * 1000;
  setTimeout(() => {
    setRandomBackground();
    scheduleBackgroundChange();
  }, randomMs);
}

window.onpopstate = async (event) => {
  if (!event.state) {
    loadCarousel();
    return;
  }

  const { path, file } = event.state;

  const res = await fetch('/movies');
  const movies = await res.json();

  function findMovieByPath(movies, parts) {
    if (parts.length === 0) return null;
    const [head, ...rest] = parts;
    for (let m of movies) {
      if (m.title === head) {
        if (rest.length === 0) return m;
        if (m.children) return findMovieByPath(m.children, rest);
      }
    }
    return null;
  }

  const movie = findMovieByPath(movies, path.split('/'));

  if (file) {
    const realFile = movie.files.find(f =>
      f.replace(/\.[^/.]+$/, "") === file
    );
    if (realFile) loadMovie(path, realFile);
    return;
  }

  expandFolder(movie, path);
};

async function initWebTV() {
  await loadSubtitleSettings();
  setRandomBackground();
  scheduleBackgroundChange();
  loadCarousel();
}

initWebTV();
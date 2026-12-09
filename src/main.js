import './style.css';
import { makeVmd } from './vmd.js';
import { convertToVmdKeys, loadTargetModel } from './retarget.js';

const app = document.querySelector('#app');
app.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <a class="brand" href="#"><span class="brand-mark">M</span><span>motionbridge</span></a>
      <span class="local-tag"><i></i> LOCAL CONVERSION</span>
    </header>
    <section class="hero">
      <div class="eyebrow">MOTION FILE CONVERTER <span>·</span> VMD EXPORT</div>
      <h1>Bring motion<br><em>into MMD.</em></h1>
      <p class="intro">Retarget motion to an MMD or VRM model, then export VMD. Your files stay on this device.</p>
    </section>
    <section class="workspace">
      <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Choose a BVH or FBX motion file">
        <input id="file" type="file" accept=".bvh,.fbx,.vrma" hidden />
        <div class="upload-icon"><span>↑</span></div>
        <div class="drop-title">Drop a motion file here</div>
        <div class="drop-sub">or <button id="browse" class="text-button">browse files</button></div>
        <div class="formats"><span>BVH</span><span>FBX</span><span>VRMA</span><b>→</b><span class="vmd">VMD</span></div>
      </div>
      <div class="file-card hidden" id="file-card">
        <div class="file-glyph">M</div><div class="file-meta"><strong id="file-name"></strong><span id="file-detail"></span></div>
        <button class="remove" id="remove" aria-label="Remove file">×</button>
      </div>
      <div class="target-model">
        <input id="target-file" type="file" accept=".vrm,.pmx,.pmd" hidden />
        <div class="target-copy"><strong>TARGET MODEL</strong><span>Use a PMX, PMD, or humanoid VRM for proportions and rest-pose retargeting.</span></div>
        <button id="target-browse" class="target-button">Choose model</button>
        <div id="target-info" class="target-info hidden"><span id="target-name"></span><button id="target-remove" aria-label="Remove target model">×</button></div>
      </div>
      <div class="options">
        <div class="options-heading"><span>EXPORT SETTINGS</span><span class="hint">Scale the retargeted root motion</span></div>
        <div class="option-grid">
          <label>Frame rate<select id="fps"><option value="30">30 fps</option><option value="60">60 fps</option><option value="24">24 fps</option><option value="120">120 fps</option></select></label>
          <label>Motion scale<div class="scale-wrap"><input id="scale" type="number" min="0.001" max="1000" step="0.1" value="1"><span>×</span></div></label>
          <label>VMD model name<input id="model" type="text" maxlength="20" value="MotionBridge" /></label>
        </div>
        <div class="mapping-note"><span class="note-icon">↗</span><span>Motion is retargeted onto the target skeleton. Root motion is scaled by source and target height.</span></div>
      </div>
      <div class="actions"><div class="status" id="status"><span class="status-dot"></span><span id="status-text">Choose a motion and target avatar</span></div><button class="convert" id="convert" disabled>Convert to VMD <span>→</span></button></div>
    </section>
    <footer><span>MotionBridge <b>0.2</b></span><span>BVH + FBX + VRMA <i>→</i> VMD</span></footer>
  </main>`;

const $ = (selector) => document.querySelector(selector);
const zone = $('#dropzone');
const input = $('#file');
let selected = null;
let targetFile = null;

function setStatus(message, state = 'idle') {
  $('#status-text').textContent = message;
  $('#status').className = `status ${state}`;
}
function setFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['bvh', 'fbx', 'vrma'].includes(ext)) return setStatus('Choose a .bvh, .fbx, or .vrma motion file', 'error');
  selected = file;
  $('#file-name').textContent = file.name;
  $('#file-detail').textContent = `${ext.toUpperCase()} · ${formatBytes(file.size)}`;
  zone.classList.add('hidden');
  $('#file-card').classList.remove('hidden');
  syncConvertButton();
  setStatus('File ready to convert');
}
function formatBytes(size) { return size < 1024 * 1024 ? `${(size / 1024).toFixed(0)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`; }
function syncConvertButton() { $('#convert').disabled = !(selected && targetFile); }
$('#browse').addEventListener('click', (e) => { e.stopPropagation(); input.click(); });
zone.addEventListener('click', () => input.click());
zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') input.click(); });
input.addEventListener('change', () => { if (input.files[0]) setFile(input.files[0]); });
$('#remove').addEventListener('click', () => { selected = null; input.value = ''; zone.classList.remove('hidden'); $('#file-card').classList.add('hidden'); syncConvertButton(); setStatus('Choose a motion and target avatar'); });
$('#target-browse').addEventListener('click', () => $('#target-file').click());
$('#target-file').addEventListener('change', () => {
  const file = $('#target-file').files[0];
  if (!file) return;
  if (!/\.(vrm|pmx|pmd)$/i.test(file.name)) return setStatus('Choose a .vrm, .pmx, or .pmd target model', 'error');
  targetFile = file;
  $('#target-name').textContent = file.name;
  $('#target-info').classList.remove('hidden');
  $('#target-browse').classList.add('hidden');
  $('#model').value = file.name.replace(/\.(vrm|pmx|pmd)$/i, '').slice(0, 20);
  syncConvertButton();
  setStatus(selected ? 'Motion and target model ready' : 'Target model ready; choose a motion');
});
$('#target-remove').addEventListener('click', () => {
  targetFile = null;
  $('#target-file').value = '';
  $('#target-info').classList.add('hidden');
  $('#target-browse').classList.remove('hidden');
  syncConvertButton();
  setStatus('Choose a motion and target avatar');
});
for (const name of ['dragenter', 'dragover']) zone.addEventListener(name, (e) => { e.preventDefault(); zone.classList.add('dragover'); });
for (const name of ['dragleave', 'drop']) zone.addEventListener(name, (e) => { e.preventDefault(); zone.classList.remove('dragover'); });
zone.addEventListener('drop', (e) => { const file = e.dataTransfer.files[0]; if (file) setFile(file); });

$('#convert').addEventListener('click', async () => {
  if (!selected || !targetFile) return;
  const button = $('#convert'); button.disabled = true; button.innerHTML = 'Converting… <span class="spinner"></span>';
  setStatus('Loading avatar and retargeting motion', 'working');
  try {
    const target = await loadTargetModel(targetFile);
    const fps = Number($('#fps').value);
    const scale = Number($('#scale').value);
    if (!(scale > 0) || !Number.isFinite(scale)) throw new Error('Motion scale must be a positive number.');
    const keys = await convertToVmdKeys(selected, target, { fps, scale });
    const bytes = makeVmd(keys, $('#model').value);
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${selected.name.replace(/\.[^.]+$/, '')}.vmd`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Retargeted ${selected.name} · ${keys.length.toLocaleString()} VMD keys`, 'success');
  } catch (error) {
    setStatus(error.message || 'Conversion failed. Check that the file is valid.', 'error');
  } finally {
    syncConvertButton(); button.innerHTML = 'Convert to VMD <span>→</span>';
  }
});


import './style.css';
import { makeVmd } from './vmd.js';
import { convertToVmdKeys, loadMotionSkeleton, loadTargetModel } from './retarget.js';
import { makeSkeletonPmx } from './pmx.js';

const app = document.querySelector('#app');
app.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <a class="brand" href="#"><span class="brand-mark">M</span><span>motionbridge</span></a>
      <div class="topbar-tools">
        <label class="language-picker"><span class="sr-only" data-i18n="languageLabel">Language</span><select id="language" aria-label="Language" data-i18n-aria="languageLabel"><option value="en">EN</option><option value="ja">日本語</option></select></label>
        <span class="local-tag"><i></i> <span data-i18n="localConversion">LOCAL CONVERSION</span></span>
      </div>
    </header>
    <section class="hero">
      <div class="eyebrow"><span data-i18n="eyebrow">MOTION FILE CONVERTER</span> <span>·</span> <span data-i18n="vmdExport">VMD EXPORT</span></div>
      <h1><span data-i18n="heroLine1">Bring motion</span><br><em data-i18n="heroLine2">into MMD.</em></h1>
      <p class="intro" data-i18n="intro">Retarget motion to an MMD or VRM model, then export VMD. Your files stay on this device.</p>
    </section>
    <section class="workspace">
      <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Choose a BVH or FBX motion file" data-i18n-aria="dropAria">
        <input id="file" type="file" accept=".bvh,.fbx,.vrma" hidden />
        <div class="upload-icon"><span>↑</span></div>
        <div class="drop-title" data-i18n="dropTitle">Drop a motion file here</div>
        <div class="drop-sub"><span data-i18n="or">or</span> <button id="browse" class="text-button" data-i18n="browse">browse files</button></div>
        <div class="formats"><span>BVH</span><span>FBX</span><span>VRMA</span><b>→</b><span class="vmd">VMD</span></div>
      </div>
      <div class="file-card hidden" id="file-card">
        <div class="file-glyph">M</div><div class="file-meta"><strong id="file-name"></strong><span id="file-detail"></span></div>
        <button class="remove" id="remove" aria-label="Remove file" data-i18n-aria="removeFile">×</button>
      </div>
      <div class="target-model">
        <input id="target-file" type="file" accept=".vrm,.pmx,.pmd" hidden />
        <div class="target-copy"><strong data-i18n="targetModel">TARGET MODEL</strong><span data-i18n="targetDescription">Use a PMX, PMD, or humanoid VRM for proportions and rest-pose retargeting.</span></div>
        <button id="target-browse" class="target-button" data-i18n="chooseModel">Choose model</button>
        <div id="target-info" class="target-info hidden"><span id="target-name"></span><button id="target-remove" aria-label="Remove target model" data-i18n-aria="removeTarget">×</button></div>
      </div>
      <div class="options">
        <div class="options-heading"><span data-i18n="exportSettings">EXPORT SETTINGS</span><span class="hint" data-i18n="scaleHint">Scale the retargeted root motion</span></div>
        <div class="option-grid">
          <label><span data-i18n="frameRate">Frame rate</span><select id="fps"><option value="30">30 fps</option><option value="60">60 fps</option><option value="24">24 fps</option><option value="120">120 fps</option></select></label>
          <label><span data-i18n="motionScale">Motion scale</span><div class="scale-wrap"><input id="scale" type="number" min="0.001" max="1000" step="0.1" value="1"><span>×</span></div></label>
          <label><span data-i18n="modelName">VMD model name</span><input id="model" type="text" maxlength="20" value="MotionBridge" /></label>
        </div>
        <div class="mapping-note"><span class="note-icon">↗</span><span data-i18n="mappingNote">Motion is retargeted onto the target skeleton. Root motion is scaled by source and target height.</span></div>
      </div>
      <div class="actions"><div class="status" id="status"><span class="status-dot"></span><span id="status-text">Choose a motion and target avatar</span></div><div class="action-buttons"><button class="skeleton-export" id="export-matched" disabled data-i18n="exportMatched">Export matched PMX + VMD</button><button class="skeleton-export" id="export-pmx" disabled data-i18n="exportPmx">Generate PMX skeleton</button><button class="convert" id="convert" disabled><span class="convert-label" data-i18n="convert">Convert to VMD</span> <span>→</span></button></div></div>
    </section>
    <footer><span>MotionBridge <b>0.2</b></span><span>BVH + FBX + VRMA <i>→</i> VMD</span></footer>
  </main>`;

const $ = (selector) => document.querySelector(selector);
const translations = {
  en: {
    languageLabel: 'Language', localConversion: 'LOCAL CONVERSION', eyebrow: 'MOTION FILE CONVERTER', vmdExport: 'VMD EXPORT',
    heroLine1: 'Bring motion', heroLine2: 'into MMD.', intro: 'Retarget motion to an MMD or VRM model, then export VMD. Your files stay on this device.',
    dropAria: 'Choose a BVH or FBX motion file', dropTitle: 'Drop a motion file here', or: 'or', browse: 'browse files',
    removeFile: 'Remove file', targetModel: 'TARGET MODEL', targetDescription: 'Use a PMX, PMD, or humanoid VRM for proportions and rest-pose retargeting.',
    chooseModel: 'Choose model', removeTarget: 'Remove target model', exportSettings: 'EXPORT SETTINGS', scaleHint: 'Scale the retargeted root motion',
    frameRate: 'Frame rate', motionScale: 'Motion scale', modelName: 'VMD model name', mappingNote: 'Export matched PMX + VMD to animate the generated skeleton. The PMX has no mesh; regular VMD export uses the chosen target.',
    convert: 'Convert to VMD', converting: 'Converting…', initialStatus: 'Choose a motion and target avatar', chooseMotion: 'Choose a .bvh, .fbx, or .vrma motion file',
    chooseModelFile: 'Choose a .vrm, .pmx, or .pmd target model', fileReady: 'File ready to convert', targetReady: 'Target model ready; choose a motion', bothReady: 'Motion and target model ready',
    loading: 'Loading avatar and retargeting motion', invalidScale: 'Motion scale must be a positive number.', conversionFailed: 'Conversion failed. Check that the file is valid.',
    converted: 'Retargeted {file} · {count} VMD keys', exportPmx: 'Generate PMX skeleton', exportingPmx: 'Building PMX skeleton…',
    exportMatched: 'Export matched PMX + VMD', exportingMatched: 'Building matched PMX and VMD…',
    matchedReady: 'Exported matched PMX/VMD · {bones} bones, {keys} keys', matchedFailed: 'Could not export a matched PMX and VMD from this file.',
    pmxReady: 'Generated a skeleton from {file} · {count} bones', pmxFailed: 'Could not generate a PMX skeleton from this file.', pmxUnsupported: 'PMX skeleton export supports BVH and FBX files.'
  },
  ja: {
    languageLabel: '言語', localConversion: 'ローカルで変換', eyebrow: 'モーションファイル変換', vmdExport: 'VMD 書き出し',
    heroLine1: 'モーションを', heroLine2: 'MMDへ。', intro: 'モーションをMMDまたはVRMモデルにリターゲットしてVMDを書き出します。ファイルはこの端末内で処理されます。',
    dropAria: 'BVHまたはFBXのモーションファイルを選択', dropTitle: 'モーションファイルをここにドロップ', or: 'または', browse: 'ファイルを選択',
    removeFile: 'ファイルを削除', targetModel: 'ターゲットモデル', targetDescription: 'PMX、PMD、またはヒューマノイドVRMを使って比率とレストポーズを合わせます。',
    chooseModel: 'モデルを選択', removeTarget: 'ターゲットモデルを削除', exportSettings: '書き出し設定', scaleHint: 'リターゲット後のルート移動を調整',
    frameRate: 'フレームレート', motionScale: 'モーション倍率', modelName: 'VMDモデル名', mappingNote: 'PMX + VMD一括出力では生成した骨格にモーションを適用します。PMXにメッシュは含まれません。通常のVMD出力では選択したモデルを使用します。',
    convert: 'VMDに変換', converting: '変換中…', initialStatus: 'モーションとアバターを選択してください', chooseMotion: '.bvh、.fbx、または.vrmaのモーションファイルを選択してください',
    chooseModelFile: '.vrm、.pmx、または.pmdのターゲットモデルを選択してください', fileReady: '変換するファイルを読み込みました', targetReady: 'ターゲットモデルを読み込みました。モーションを選択してください', bothReady: 'モーションとターゲットモデルを読み込みました',
    loading: 'アバターを読み込み、モーションをリターゲットしています', invalidScale: 'モーション倍率には正の数を入力してください。', conversionFailed: '変換に失敗しました。ファイルが有効か確認してください。',
    converted: '{file}をリターゲットしました · VMDキー {count}個', exportPmx: 'PMX骨格を生成', exportingPmx: 'PMX骨格を生成中…',
    exportMatched: 'PMX + VMDを一括出力', exportingMatched: 'PMXとVMDを生成中…',
    matchedReady: '対応したPMX/VMDを出力しました · ボーン {bones}本、キー {keys}個', matchedFailed: '対応したPMXとVMDを生成できませんでした。',
    pmxReady: '{file}から骨格を生成しました · ボーン {count}本', pmxFailed: 'このファイルからPMX骨格を生成できませんでした。', pmxUnsupported: 'PMX骨格の生成はBVHまたはFBXに対応しています。'
  }
};
let language = localStorage.getItem('motionbridge-language') === 'ja' ? 'ja' : 'en';
let statusMessage = { key: 'initialStatus', params: {} };
let isConverting = false;
function t(key, params = {}) {
  return (translations[language][key] || translations.en[key] || key).replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
}
function renderLanguage() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = t(element.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach((element) => { element.setAttribute('aria-label', t(element.dataset.i18nAria)); });
  $('#language').value = language;
  if (!isConverting) $('.convert-label').textContent = t('convert');
  $('#status-text').textContent = t(statusMessage.key, statusMessage.params);
}
function setStatus(key, state = 'idle', params = {}) {
  statusMessage = { key, params };
  $('#status-text').textContent = t(key, params);
  $('#status').className = `status ${state}`;
}
$('#language').addEventListener('change', () => {
  language = $('#language').value;
  localStorage.setItem('motionbridge-language', language);
  renderLanguage();
});
const zone = $('#dropzone');
const input = $('#file');
let selected = null;
let targetFile = null;

function setFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['bvh', 'fbx', 'vrma'].includes(ext)) return setStatus('chooseMotion', 'error');
  selected = file;
  $('#file-name').textContent = file.name;
  $('#file-detail').textContent = `${ext.toUpperCase()} · ${formatBytes(file.size)}`;
  zone.classList.add('hidden');
  $('#file-card').classList.remove('hidden');
  syncConvertButton();
  setStatus('fileReady');
}
function formatBytes(size) { return size < 1024 * 1024 ? `${(size / 1024).toFixed(0)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`; }
function syncConvertButton() {
  $('#convert').disabled = !(selected && targetFile) || isConverting;
  $('#export-pmx').disabled = !(selected && /\.(bvh|fbx)$/i.test(selected.name)) || isConverting;
  $('#export-matched').disabled = !(selected && /\.(bvh|fbx)$/i.test(selected.name)) || isConverting;
}
renderLanguage();
$('#browse').addEventListener('click', (e) => { e.stopPropagation(); input.click(); });
zone.addEventListener('click', () => input.click());
zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') input.click(); });
input.addEventListener('change', () => { if (input.files[0]) setFile(input.files[0]); });
$('#remove').addEventListener('click', () => { selected = null; input.value = ''; zone.classList.remove('hidden'); $('#file-card').classList.add('hidden'); syncConvertButton(); setStatus('initialStatus'); });
$('#target-browse').addEventListener('click', () => $('#target-file').click());
$('#target-file').addEventListener('change', () => {
  const file = $('#target-file').files[0];
  if (!file) return;
  if (!/\.(vrm|pmx|pmd)$/i.test(file.name)) return setStatus('chooseModelFile', 'error');
  targetFile = file;
  $('#target-name').textContent = file.name;
  $('#target-info').classList.remove('hidden');
  $('#target-browse').classList.add('hidden');
  $('#model').value = file.name.replace(/\.(vrm|pmx|pmd)$/i, '').slice(0, 20);
  syncConvertButton();
  setStatus(selected ? 'bothReady' : 'targetReady');
});
$('#target-remove').addEventListener('click', () => {
  targetFile = null;
  $('#target-file').value = '';
  $('#target-info').classList.add('hidden');
  $('#target-browse').classList.remove('hidden');
  syncConvertButton();
  setStatus('initialStatus');
});
for (const name of ['dragenter', 'dragover']) zone.addEventListener(name, (e) => { e.preventDefault(); zone.classList.add('dragover'); });
for (const name of ['dragleave', 'drop']) zone.addEventListener(name, (e) => { e.preventDefault(); zone.classList.remove('dragover'); });
zone.addEventListener('drop', (e) => { const file = e.dataTransfer.files[0]; if (file) setFile(file); });

$('#convert').addEventListener('click', async () => {
  if (!selected || !targetFile) return;
  const button = $('#convert'); isConverting = true; button.disabled = true; $('.convert-label').textContent = t('converting');
  syncConvertButton();
  setStatus('loading', 'working');
  try {
    const target = await loadTargetModel(targetFile);
    const fps = Number($('#fps').value);
    const scale = Number($('#scale').value);
    if (!(scale > 0) || !Number.isFinite(scale)) { setStatus('invalidScale', 'error'); return; }
    const keys = await convertToVmdKeys(selected, target, { fps, scale });
    const isTPose = !selected.name.toLowerCase().endsWith('.vrma');
    const bytes = makeVmd(keys, $('#model').value, { isTPose });
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${selected.name.replace(/\.[^.]+$/, '')}.vmd`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('converted', 'success', { file: selected.name, count: keys.length.toLocaleString() });
  } catch (error) {
    console.error(error);
    setStatus('conversionFailed', 'error');
  } finally {
    isConverting = false; syncConvertButton(); $('.convert-label').textContent = t('convert');
  }
});

$('#export-pmx').addEventListener('click', async () => {
  if (!selected || isConverting) return;
  const button = $('#export-pmx');
  isConverting = true;
  syncConvertButton();
  button.textContent = t('exportingPmx');
  setStatus('exportingPmx', 'working');
  try {
    const bones = await loadMotionSkeleton(selected);
    const bytes = makeSkeletonPmx(bones, `${selected.name.replace(/\.[^.]+$/, '')} Skeleton`);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${selected.name.replace(/\.[^.]+$/, '')}.pmx`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('pmxReady', 'success', { file: selected.name, count: bones.length.toLocaleString() });
  } catch (error) {
    console.error(error);
    setStatus(error.message.includes('VRMA') ? 'pmxUnsupported' : 'pmxFailed', 'error');
  } finally {
    isConverting = false;
    syncConvertButton();
    button.textContent = t('exportPmx');
  }
});

$('#export-matched').addEventListener('click', async () => {
  if (!selected || isConverting) return;
  const file = selected;
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const modelName = $('#model').value || `${baseName} Skeleton`;
  const button = $('#export-matched');
  isConverting = true;
  syncConvertButton();
  button.textContent = t('exportingMatched');
  setStatus('exportingMatched', 'working');
  try {
    const scale = Number($('#scale').value);
    if (!(scale > 0) || !Number.isFinite(scale)) { setStatus('invalidScale', 'error'); return; }
    const bones = await loadMotionSkeleton(file);
    const pmxBytes = makeSkeletonPmx(bones, modelName);
    const generatedTarget = new File([pmxBytes], `${baseName}.pmx`, { type: 'application/octet-stream' });
    const target = await loadTargetModel(generatedTarget);
    const keys = await convertToVmdKeys(file, target, {
      fps: Number($('#fps').value), scale, scaleToTarget: false
    });
    const vmdBytes = makeVmd(keys, modelName);
    const outputs = [
      [`${baseName}.pmx`, pmxBytes],
      [`${baseName}.vmd`, vmdBytes]
    ];
    for (const [name, bytes] of outputs) {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setStatus('matchedReady', 'success', { bones: bones.length.toLocaleString(), keys: keys.length.toLocaleString() });
  } catch (error) {
    console.error(error);
    setStatus('matchedFailed', 'error');
  } finally {
    isConverting = false;
    syncConvertButton();
    button.textContent = t('exportMatched');
  }
});

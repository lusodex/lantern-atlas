// Build a portable portfolio without a server, installer or external assets.
import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const buildOutput = await build({
  logLevel: 'warn',
  build: { write: false, assetsInlineLimit: () => true, modulePreload: false }
});
const bundle = Array.isArray(buildOutput) ? buildOutput[0] : buildOutput;
const entry = bundle.output.find((item) => item.type === 'chunk' && item.isEntry);
const css = bundle.output.find((item) => item.fileName.endsWith('.css'));
if (!entry || !css || entry.imports.length || entry.dynamicImports.length) {
  throw new Error('Expected a single JavaScript entry and stylesheet.');
}
const data = async (path) => (await readFile(path)).toString('base64');
const logo = 'data:image/svg+xml;base64,' + (await data('public/lantern.svg'));
const editor = (await readFile('index.html', 'utf8'))
  .replace('</head>', () => '<style>' + css.source + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => '<script type="module">' + entry.code.replaceAll('</script', '<\\/script') + '</script>'
  )
  .replaceAll('./lantern.svg', logo);

// Use one Blob per attachment. Both the thumbnail and the download use the original PNG bytes.
const files = ['editor.png', 'revealed.png', 'Bellwater.png', 'lantern-atlas.mp4'];
let html = await readFile('portfolio/index.html', 'utf8');
const media = {};
for (const filename of files) {
  const type = filename.endsWith('.png') ? 'image/png' : 'video/mp4';
  media[filename] = [type, await data('portfolio/' + filename)];
  for (const attr of ['src', 'href', 'poster']) {
    const tag = attr + '="' + filename + '"';
    html = html.replaceAll(tag, 'data-' + tag);
  }
}
const script = `<script>
  function bytes(text) {
    const binary=atob(text);
    const array=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++) array[i]=binary.charCodeAt(i);
    return array;
  }
  const media=${JSON.stringify(media)};
  for(const [filename,[type,encoded]] of Object.entries(media)) {
    const url=URL.createObjectURL(new Blob([bytes(encoded)],{type}));
    for(const attr of ['src','href','poster']) {
      for(const element of document.querySelectorAll('[data-'+attr+']')) {
        if(element.dataset[attr]===filename) element.setAttribute(attr,url);
      }
    }
  }
  const launch=document.querySelector('#try');
  launch.hidden=false;
  launch.addEventListener('click',()=>{
    document.querySelector('iframe').srcdoc=new TextDecoder().decode(bytes('${Buffer.from(editor).toString('base64')}'));
  },{once:true});
</script>`;
html = html.replace('<script>', () => script + '<script>');
await mkdir('release', { recursive: true });
await writeFile('release/Lantern-Atlas.html', html);
console.log('Created release/Lantern-Atlas.html');

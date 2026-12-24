// Leitura e gravação de JSON sem perder as macros se o PC desligar no meio da gravação:
// grava ao lado, espera chegar ao disco e só então troca. A última versão boa fica em ".bak".
const fs = require("fs");
const path = require("path");

const copied = new Set(); // cada arquivo ganha a cópia boa uma vez por abertura
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function writeFile(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  let fd;
  try { fd = fs.openSync(tmp, "w"); } catch { return fs.writeFileSync(file, data); } // pasta que não aceita arquivo novo
  try {
    try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    for (let i = 0; ; i++) {
      try { return fs.renameSync(tmp, file); }
      catch (e) { // Windows: o antivírus ou outro programa está lendo o arquivo neste instante
        if (i >= 10 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e;
        pause(30);
      }
    }
  } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
}

const writeJson = (file, value) => writeFile(file, JSON.stringify(value, null, 2));

// lê um JSON qualquer (ex.: o arquivo que a pessoa escolheu para importar)
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch { return fallback; }
}

// lê o arquivo do app; se ele estiver estragado, volta para a última cópia boa e guarda o estragado ao lado
function loadJson(file, fallback) {
  const parse = (f) => JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
  let value;
  try { value = parse(file); }
  catch (e) {
    if (!(e instanceof SyntaxError)) return fallback; // ainda não existe
    try { fs.copyFileSync(file, file + ".estragado"); } catch { /* sem disco */ }
    try { return parse(file + ".bak"); } catch { return fallback; }
  }
  if (!copied.has(file)) { copied.add(file); try { fs.copyFileSync(file, file + ".bak"); } catch { /* sem disco */ } }
  return value;
}

module.exports = { readJson, loadJson, writeJson };

// Ceklis Bahan Ajar - logika aplikasi + export XLSX (tanpa dependensi eksternal)
(function(){
  'use strict';

  const STORAGE_KEY = 'ceklis_bahan_ajar_v1';
  const FIELDS = {
    bahanAjar: 'Bahan Ajar',
    soalJawaban: 'Latihan & Jawaban',
    ulanganJawaban: 'Ulangan & Jawaban',
    variasiSoalJawaban: 'Variasi Soal & Jawaban'
  };

  let items = load();

  // ---------- Storage ----------
  function load(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      if(!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    }catch(e){ return []; }
  }
  function save(){
    try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }catch(e){}
    queueSync();
  }

  // ---------- Sinkronisasi cloud (semua orang melihat data yang sama) ----------
  const API = 'https://api.restful-api.dev/objects/ff808181a2289a8e01a289913a9950e0';
  let syncTimer = null;

  function setStatus(text, busy){
    const el = document.getElementById('syncStatus');
    if(!el) return;
    el.textContent = text;
    el.classList.toggle('busy', !!busy);
  }

  function norm(arr){
    return arr.slice().sort((x,y)=>String(x.id).localeCompare(String(y.id))).map(x => ({...x}));
  }

  function mergeRemote(local, remote){
    const byId = new Map(local.map(x => [x.id, x]));
    for(const r of remote){
      if(!r || !r.id) continue;
      const cur = byId.get(r.id);
      if(!cur) { byId.set(r.id, r); continue; }
      const lt = cur.updatedAt || cur.createdAt || 0;
      const rt = r.updatedAt || r.createdAt || 0;
      if(rt >= lt) byId.set(r.id, { ...cur, ...r });
    }
    return Array.from(byId.values());
  }

  async function pullRemote(apply){
    try{
      const res = await fetch(API, {cache:'no-store'});
      if(!res.ok) throw new Error('HTTP '+res.status);
      const data = await res.json();
      const remote = (data && data.data && Array.isArray(data.data.items)) ? data.data.items : [];
      if(apply){
        const merged = mergeRemote(items, remote);
        if(JSON.stringify(norm(merged)) !== JSON.stringify(norm(items))){
          items = merged;
          try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }catch(e){}
          renderAll();
        }
      }
      setStatus('Tersinkron - semua orang melihat data ini', false);
    }catch(e){
      setStatus('Offline - data hanya di perangkat ini', false);
    }
  }

  async function pushRemote(){
    try{
      // ambil dulu data terbaru agar perubahan pengguna lain tidak tertimpa
      try{
        const r = await fetch(API, {cache:'no-store'});
        if(r.ok){
          const d = await r.json();
          const remote = (d && d.data && Array.isArray(d.data.items)) ? d.data.items : [];
          items = mergeRemote(items, remote);
          try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }catch(e){}
        }
      }catch(e){}
      const body = JSON.stringify({ name:'ceklis-bahan-ajar', data:{ items } });
      const res = await fetch(API, {method:'PUT', headers:{'Content-Type':'application/json'}, body});
      if(!res.ok) throw new Error('HTTP '+res.status);
      setStatus('Tersinkron - semua orang melihat data ini', false);
    }catch(e){
      setStatus('Gagal sinkron - coba lagi nanti', false);
    }
  }

  function queueSync(){
    clearTimeout(syncTimer);
    setStatus('Menyimpan...', true);
    syncTimer = setTimeout(pushRemote, 900);
  }

  // ---------- Helpers ----------
  function uid(){ return 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,7); }
  function esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function emptyItem(){
    return { id: uid(), kelas:'', sekolah:'', guru:'', mapel:'', topik:'', format:'Softcopy', catatan:'',
      bahanAjar:false, soalJawaban:false, ulanganJawaban:false, variasiSoalJawaban:false,
      createdAt: Date.now() };
  }
  const CHECK_KEYS = Object.keys(FIELDS);

  // ---------- Render ----------
  function getFiltered(){
    const fk = document.getElementById('filterKelas').value;
    const q = document.getElementById('filterCari').value.trim().toLowerCase();
    return items.filter(it => {
      if(fk && it.kelas !== fk) return false;
      if(q){
        const hay = (it.kelas+' '+it.sekolah+' '+it.guru+' '+it.mapel+' '+it.topik+' '+(it.format||'')+' '+it.catatan).toLowerCase();
        if(!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderFilterOptions(){
    const sel = document.getElementById('filterKelas');
    const cur = sel.value;
    const kelasSet = Array.from(new Set(items.map(i=>i.kelas).filter(Boolean))).sort();
    sel.innerHTML = '<option value="">Semua Kelas</option>' +
      kelasSet.map(k => `<option${k===cur?' selected':''}>${esc(k)}</option>`).join('');
  }

  function renderSummary(){
    const total = items.length;
    const totalCells = total * CHECK_KEYS.length;
    const doneCells = items.reduce((acc,it)=> acc + CHECK_KEYS.filter(k=>it[k]).length, 0);
    const pct = totalCells ? Math.round(doneCells/totalCells*100) : 0;
    const lengkap = items.filter(it => CHECK_KEYS.every(k=>it[k])).length;

    const sum = document.getElementById('summary');
    if(!sum.dataset.built){
      sum.dataset.built = '1';
      sum.innerHTML = `
        <div class="stat">
          <div class="label">Total Materi</div>
          <div class="value" id="statTotal">0</div>
          <div class="sub"><span id="statLengkap">0</span> materi lengkap semua komponen</div>
        </div>
        <div class="stat">
          <div class="label">Kelengkapan</div>
          <div class="value" id="statPct">0%</div>
          <div class="sub"><span id="statCells">0</span> dari <span id="statCellsTotal">0</span> komponen terceklis</div>
          <div class="progress"><i id="statBar"></i></div>
        </div>
        <div class="stat">
          <div class="label">Belum Lengkap</div>
          <div class="value" id="statKurang">0</div>
          <div class="sub">masih ada komponen kosong</div>
        </div>`;
    }
    const D3M = window.D3Motion;
    if(D3M){
      D3M.countTo(document.getElementById('statTotal'), total, {dur:700});
      D3M.countTo(document.getElementById('statPct'), pct, {dur:800, suffix:'%'});
      D3M.countTo(document.getElementById('statKurang'), total - lengkap, {dur:700});
      D3M.countTo(document.getElementById('statLengkap'), lengkap, {dur:700});
      D3M.countTo(document.getElementById('statCells'), doneCells, {dur:800});
      document.getElementById('statCellsTotal').textContent = totalCells;
    }
    document.getElementById('statBar').style.width = pct + '%';
  }

  function renderTable(){
    const tbody = document.getElementById('tbody');
    const empty = document.getElementById('emptyState');
    const list = getFiltered();
    if(!items.length){
      tbody.innerHTML = '';
      empty.style.display = 'block';
      empty.textContent = 'Belum ada data. Tambahkan materi di atas untuk mulai mengecek.';
      return;
    }
    if(!list.length){
      tbody.innerHTML = '';
      empty.style.display = 'block';
      empty.textContent = 'Tidak ada materi yang cocok dengan filter.';
      return;
    }
    empty.style.display = 'none';

    tbody.innerHTML = list.map((it, idx) => `
      <tr data-id="${it.id}">
        <td class="no" data-label="No">${idx+1}</td>
        <td class="kelas" data-label="Kelas">${esc(it.kelas)}</td>
        <td data-label="Sekolah">${esc(it.sekolah)}</td>
        <td data-label="Guru">${esc(it.guru)}</td>
        <td class="mapel" data-label="Mapel">${esc(it.mapel)}</td>
        <td class="topik" data-label="Bab / Topik">${esc(it.topik)}</td>
        <td class="format-cell" data-label="Format Bahan">
          <select data-field="format" class="format-sel">
            ${['Softcopy','Hardcopy','Softcopy & Hardcopy'].map(v => `<option${(it.format||'Softcopy')===v?' selected':''}>${esc(v)}</option>`).join('')}
          </select>
        </td>
        ${CHECK_KEYS.map(k => `
          <td class="ctr${it[k]?' on':''}" data-label="${esc(FIELDS[k])}">
            <input type="checkbox" class="chk" data-field="${k}" ${it[k]?'checked':''} aria-label="${esc(FIELDS[k])}">
          </td>`).join('')}
        <td class="catatan" data-label="Catatan">
          <input type="text" data-field="catatan" value="${esc(it.catatan)}" placeholder="catatan...">
        </td>
        <td class="ctr">
          <button class="btn ghost" data-action="delete" title="Hapus">Hapus</button>
        </td>
      </tr>`).join('');
  }

  const SEED = { dlSekolah:['Penabur'], dlGuru:['Kabul'] };
  function renderDatalists(){
    const map = { dlSekolah:'sekolah', dlGuru:'guru', dlTopik:'topik' };
    Object.keys(map).forEach(id => {
      const el = document.getElementById(id);
      if(!el) return;
      const vals = Array.from(new Set([...(SEED[id]||[]), ...items.map(i => (i[map[id]]||'').trim())].filter(Boolean))).sort((a,b)=>a.localeCompare(b,'id'));
      el.innerHTML = vals.map(v => `<option value="${esc(v)}"></option>`).join('');
    });
    // Mapel select: Matematika & Fisika + nilai yang pernah tersimpan
    const sel = document.getElementById('fMapel');
    if(sel){
      const base = ['Matematika','Fisika'];
      const extra = Array.from(new Set(items.map(i => (i.mapel||'').trim()).filter(Boolean))).filter(v => !base.includes(v)).sort((a,b)=>a.localeCompare(b,'id'));
      const cur = sel.value;
      sel.innerHTML = '<option value="">Pilih mapel</option>' + [...base, ...extra].map(v => `<option${v===cur?' selected':''}>${esc(v)}</option>`).join('');
    }
  }

  function renderAll(){
    renderFilterOptions();
    renderDatalists();
    renderSummary();
    renderTable();
    if(window.D3Motion){
      D3Motion.reveal(document);
      D3Motion.magnetic(document.getElementById('btnExport'));
      document.querySelectorAll('#tbody tr').forEach((tr, i) => {
        tr.style.transitionDelay = Math.min(i * 30, 240) + 'ms';
        tr.classList.add('row-in');
      });
    }
  }

  // ---------- Events ----------
  function bindEvents(){
    document.getElementById('formTambah').addEventListener('submit', function(e){
      e.preventDefault();
      const kelas = document.getElementById('fKelas').value;
      const sekolah = document.getElementById('fSekolah').value.trim();
      const guru = document.getElementById('fGuru').value.trim();
      const mapel = document.getElementById('fMapel').value.trim();
      const topik = document.getElementById('fTopik').value.trim();
      const format = document.getElementById('fFormat').value;
      if(!kelas || !sekolah || !guru || !mapel || !topik) return;
      items.push({ ...emptyItem(), kelas, sekolah, guru, mapel, topik, format });
      save();
      this.reset();
      renderAll();
    });

    document.getElementById('tbody').addEventListener('change', function(e){
      const tr = e.target.closest('tr');
      if(!tr) return;
      const it = items.find(x => x.id === tr.dataset.id);
      if(!it) return;
      const field = e.target.dataset.field;
      if(!field) return;
      if(e.target.type === 'checkbox'){
        it[field] = e.target.checked;
        e.target.closest('td').classList.toggle('on', e.target.checked);
        if(window.D3Motion) D3Motion.pop(e.target);
      } else it[field] = e.target.value;
      it.updatedAt = Date.now();
      save();
      renderSummary();
    });

    document.getElementById('tbody').addEventListener('input', function(e){
      if(e.target.type === 'checkbox') return;
      const tr = e.target.closest('tr');
      if(!tr) return;
      const it = items.find(x => x.id === tr.dataset.id);
      if(!it) return;
      const field = e.target.dataset.field;
      if(field) { it[field] = e.target.value; it.updatedAt = Date.now(); save(); }
    });

    document.getElementById('tbody').addEventListener('click', function(e){
      const btn = e.target.closest('[data-action="delete"]');
      if(!btn) return;
      const tr = btn.closest('tr');
      const it = items.find(x => x.id === tr.dataset.id);
      if(!it) return;
      if(confirm(`Hapus materi "${it.mapel} - ${it.topik}" untuk kelas ${it.kelas} (${it.sekolah}, ${it.guru})?`)){
        items = items.filter(x => x.id !== it.id);
        save();
        renderAll();
      }
    });

    document.getElementById('filterKelas').addEventListener('change', renderTable);
    document.getElementById('filterCari').addEventListener('input', renderTable);
    document.getElementById('btnExport').addEventListener('click', exportXlsx);
  }

  // ---------- XLSX export (tanpa library) ----------
  // Membuat file .xlsx valid: ZIP store (tanpa kompresi) berisi XML minimal.
  function xmlEsc(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  // CRC32 tabel
  const CRC_TABLE = (function(){
    const t = new Uint32Array(256);
    for(let n=0;n<256;n++){
      let c = n;
      for(let k=0;k<8;k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes){
    let c = 0xFFFFFFFF;
    for(let i=0;i<bytes.length;i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function strToBytes(str){
    return new TextEncoder().encode(str);
  }

  // Bangun ZIP metode STORE dari array {name, data:Uint8Array}
  function buildZip(files){
    const chunks = [];
    const central = [];
    let offset = 0;
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
    const dosDate = (((now.getFullYear() - 1980) & 0x7F) << 9) | (((now.getMonth()+1) & 0x0F) << 5) | (now.getDate() & 0x1F);

    for(const f of files){
      const nameBytes = encoder.encode(f.name);
      const data = f.data;
      const crc = crc32(data);
      const size = data.length;

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);           // version needed
      lv.setUint16(6, 0x0800, true);       // flag: UTF-8
      lv.setUint16(8, 0, true);            // method store
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      chunks.push(local, data);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += local.length + size;
    }

    const centralSize = central.reduce((a,b)=>a+b.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, central.length, true);
    ev.setUint16(10, central.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...chunks, ...central, end], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }

  function colLetter(n){ // 1 -> A
    let s = '';
    while(n > 0){ const m = (n-1) % 26; s = String.fromCharCode(65+m) + s; n = Math.floor((n-1)/26); }
    return s;
  }

  function cellXml(ref, value, styleIdx){
    const s = styleIdx != null ? ` s="${styleIdx}"` : '';
    if(typeof value === 'number'){
      return `<c r="${ref}"${s}><v>${value}</v></c>`;
    }
    const v = value == null ? '' : String(value);
    if(v === '') return `<c r="${ref}"${s}/>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  }

  function sheetXml(rows){
    const rowXml = rows.map((cells, rIdx) => {
      const r = rIdx + 1;
      const cXml = cells.map((c, cIdx) => {
        const ref = colLetter(cIdx+1) + r;
        if(c && typeof c === 'object'){
          if(c.f) return `<c r="${ref}"${c.s!=null?` s="${c.s}"`:''}><f>${c.f}</f></c>`;
          return cellXml(ref, c.v, c.s);
        }
        return cellXml(ref, c, null);
      }).join('');
      return `<row r="${r}">${cXml}</row>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>${rowXml}</sheetData></worksheet>`;
  }

  const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3">
  <font><sz val="11"/><name val="Calibri"/></font>
  <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  <font><b/><sz val="11"/><name val="Calibri"/></font>
</fonts>
<fills count="4">
  <fill><patternFill patternType="none"/></fill>
  <fill><patternFill patternType="gray125"/></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFE8F7EE"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
  <border><left/><right/><top/><bottom/><diagonal/></border>
  <border><left style="thin"><color rgb="FFD0D7E5"/></left><right style="thin"><color rgb="FFD0D7E5"/></right><top style="thin"><color rgb="FFD0D7E5"/></top><bottom style="thin"><color rgb="FFD0D7E5"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
  <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
  <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  function buildXlsx(){
    const headers = ['No','Kelas','Nama Sekolah','Nama Guru','Mata Pelajaran','Bab / Topik','Format Bahan',
      'Bahan Ajar','Latihan & Jawaban','Ulangan & Jawaban','Variasi Soal & Jawaban','Catatan'];

    const row1 = headers.map(h => ({ v:h, s:1 }));
    const dataRows = items.map((it, i) => {
      const cek = k => it[k] ? '✓' : '-';
      return [
        { v:i+1, s:2 },
        { v:it.kelas, s:2 },
        { v:it.sekolah || '', s:2 },
        { v:it.guru || '', s:2 },
        { v:it.mapel, s:2 },
        { v:it.topik, s:2 },
        { v:it.format || 'Softcopy', s:2 },
        { v:cek('bahanAjar'), s: it.bahanAjar ? 3 : 2 },
        { v:cek('soalJawaban'), s: it.soalJawaban ? 3 : 2 },
        { v:cek('ulanganJawaban'), s: it.ulanganJawaban ? 3 : 2 },
        { v:cek('variasiSoalJawaban'), s: it.variasiSoalJawaban ? 3 : 2 },
        { v:it.catatan || '', s:2 }
      ];
    });

    // Baris ringkasan di bagian bawah
    const n = items.length;
    const sumRow = [
      '', { v:'RINGKASAN', s:2 }, '', '', '', '', '',
      { f:`COUNTIF(H2:H${n+1},"✓")`, s:2 },
      { f:`COUNTIF(I2:I${n+1},"✓")`, s:2 },
      { f:`COUNTIF(J2:J${n+1},"✓")`, s:2 },
      { f:`COUNTIF(K2:K${n+1},"✓")`, s:2 },
      { v:`dari ${n} materi`, s:2 }
    ];

    const rows = [row1, ...dataRows];
    if(n > 0) rows.push([]); // baris kosong
    if(n > 0) rows.push(sumRow);

    const sheet = sheetXml(rows);

    const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Ceklis Bahan Ajar" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    const files = [
      { name:'[Content_Types].xml', data: strToBytes(contentTypes) },
      { name:'_rels/.rels', data: strToBytes(rootRels) },
      { name:'xl/workbook.xml', data: strToBytes(workbook) },
      { name:'xl/_rels/workbook.xml.rels', data: strToBytes(workbookRels) },
      { name:'xl/styles.xml', data: strToBytes(STYLES_XML) },
      { name:'xl/worksheets/sheet1.xml', data: strToBytes(sheet) }
    ];
    return buildZip(files);
  }

  function exportXlsx(){
    if(!items.length){ alert('Belum ada data untuk diekspor.'); return; }
    const blob = buildXlsx();
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ceklis-bahan-ajar-${stamp}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 3000);
  }

  // ---------- Init ----------
  document.addEventListener('DOMContentLoaded', function(){
    bindEvents();
    renderAll();
    setStatus('Memuat data bersama...', true);
    pullRemote(true);
    setInterval(() => pullRemote(true), 15000);
    document.addEventListener('visibilitychange', () => {
      if(document.visibilityState === 'visible') pullRemote(true);
    });
  });
})();

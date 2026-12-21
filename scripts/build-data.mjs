import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

const ROOT = process.cwd();
const SOURCE = fs.existsSync(path.join(ROOT,'AB-UNIFICADO.xlsx')) ? path.join(ROOT,'AB-UNIFICADO.xlsx') : path.join(ROOT,'LISTAS-AB-ACTUALIZADO.xlsx');
const OUTPUT = path.join(ROOT, 'static', 'listas-ab-data.js');

const norm = (v='') => String(v ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toUpperCase().trim().replace(/\s+/g,' ');

const HEADER_MAP = {
  'COMPANIA':'COMPAÑÍA','IAFA':'COMPAÑÍA','ASEGURADORA':'COMPAÑÍA','FINANCIADOR':'COMPAÑÍA',
  'SUB CIA':'SUB CIA','SUBCIA':'SUB CIA','SUB COMPANIA':'SUB CIA','PRODUCTO':'SUB CIA','PLAN':'SUB CIA',
  'ID':'ID','CODIGO':'ID','CODIGO ID':'ID','COD':'ID','LISTA':'LISTA','TIPO LISTA':'LISTA','LISTA AB':'LISTA',
  'TECNOLOGIA':'TECNOLOGÍA','PRESTACION':'TECNOLOGÍA','DESCRIPCION':'TECNOLOGÍA','SERVICIO':'TECNOLOGÍA','PROCEDIMIENTO':'TECNOLOGÍA','SERVICIO O PROCEDIMIENTO':'SERVICIO O PROCEDIMIENTO',
  'COBERTURA':'COBERTURA','ESTADO COBERTURA':'COBERTURA','CONDICIONES':'CONDICIONES','CONDICION':'CONDICIONES',
  'EXCEPCIONES':'EXCEPCIONES','EXCEPCIONES/':'EXCEPCIONES','EXCEPCION':'EXCEPCIONES','DETALLES':'DETALLES','DETALLE':'DETALLES','OBSERVACIONES':'DETALLES','OBSERVACION':'DETALLES',
  'PALABRAS CLAVE':'PALABRAS CLAVE','KEYWORDS':'PALABRAS CLAVE','REQUIERE CG':'REQUIERE CG','CARTA DE GARANTIA':'REQUIERE CG','REQUIERE CARTA DE GARANTIA':'REQUIERE CG',
  'CONDICIONES / EXCEPCIONES':'CONDICIONES / EXCEPCIONES','CONDICIONES/EXCEPCIONES':'CONDICIONES / EXCEPCIONES',
  'CODIGOS DE FARMACIA VINCULADOS':'CÓDIGOS DE FARMACIA VINCULADOS',
  'MEDICAMENTO, PRESENTACION Y CONCENTRACION':'Medicamento, presentación y concentración'
};

function rowsFromSheet(ws){
  return XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false});
}

function inferCompany(name){
  const n=norm(name);
  const vals=[['PACIFICO','Pacífico'],['RIMAC','Rímac'],['MAPFRE','Mapfre'],['SANITAS','Sanitas'],['LA POSITIVA','La Positiva'],['POSITIVA','Positiva']];
  for(const [needle,label] of vals) if(n.includes(needle)) return label;
  return '';
}

function parseMedicamentos(codesRaw='',medsRaw=''){
  const codes=String(codesRaw||'').split(/[;/\n]+/).map(x=>x.trim()).filter(Boolean);
  const raw=String(medsRaw||'').trim();
  const parts=(raw.includes('\n')?raw.split(/\n+/):raw.split(/;+/)).map(x=>x.trim()).filter(Boolean);
  const out=[],seen=new Set();
  for(const part of parts){
    const m=part.match(/^\s*([A-Za-z0-9./]+)\s*(?:\||—|–|-|:)\s*(.+?)\s*$/);
    let codigo='',descripcion=part;
    if(m && /^\d+[A-Za-z0-9./]*$/.test(m[1].trim())){codigo=m[1].trim();descripcion=m[2].trim();}
    const key=(codigo+'||'+descripcion).toLowerCase();if(seen.has(key))continue;seen.add(key);
    out.push({codigo,descripcion,display:[codigo,descripcion].filter(Boolean).join(' · ')});
  }
  const present=new Set(out.map(x=>x.codigo).filter(Boolean));
  for(const codigo of codes)if(!present.has(codigo)){const key=(codigo+'||').toLowerCase();if(!seen.has(key)){seen.add(key);out.push({codigo,descripcion:'',display:codigo});}}
  return out;
}

function parseListas(wb){
  const records=[];
  for(const sheetName of wb.SheetNames){
    const rows=rowsFromSheet(wb.Sheets[sheetName]);
    let hi=-1,mapping={};
    for(let i=0;i<Math.min(rows.length,25);i++){
      const cand={};
      rows[i].forEach((v,j)=>{const k=HEADER_MAP[norm(v)];if(k)cand[j]=k;});
      const vals=Object.values(cand);
      if((vals.includes('TECNOLOGÍA')||vals.includes('SERVICIO O PROCEDIMIENTO'))&&(vals.length>=3||vals.includes('LISTA'))){hi=i;mapping=cand;break;}
    }
    if(hi<0) continue;
    const sheetCompany=inferCompany(sheetName);
    for(const row of rows.slice(hi+1)){
      const rec={};
      for(const [j,k] of Object.entries(mapping)) rec[k]=String(row[Number(j)]??'').trim();
      if(!rec['TECNOLOGÍA']&&rec['SERVICIO O PROCEDIMIENTO']) rec['TECNOLOGÍA']=rec['SERVICIO O PROCEDIMIENTO'];
      if(!rec['SERVICIO O PROCEDIMIENTO']&&rec['TECNOLOGÍA']) rec['SERVICIO O PROCEDIMIENTO']=rec['TECNOLOGÍA'];
      if(!rec['TECNOLOGÍA']) continue;
      if(!rec['COMPAÑÍA']&&sheetCompany) rec['COMPAÑÍA']=sheetCompany;
      for(const k of ['COMPAÑÍA','SUB CIA','ID','LISTA','COBERTURA','CONDICIONES','EXCEPCIONES','DETALLES','PALABRAS CLAVE','REQUIERE CG']) rec[k]=rec[k]||'';
      if(!rec['CONDICIONES / EXCEPCIONES']) rec['CONDICIONES / EXCEPCIONES']=[rec.CONDICIONES&&`Condiciones: ${rec.CONDICIONES}`,rec.EXCEPCIONES&&`Excepciones: ${rec.EXCEPCIONES}`].filter(Boolean).join('\n');
      rec.MEDICAMENTOS=parseMedicamentos(rec['CÓDIGOS DE FARMACIA VINCULADOS'],rec['Medicamento, presentación y concentración']);
      rec['MEDICAMENTOS TEXTO']=rec.MEDICAMENTOS.map(m=>m.display).join(' | ');
      records.push(rec);
    }
  }
  if(!records.length) throw new Error('No se detectaron filas válidas de LISTAS AB. Verifica los encabezados del Excel.');
  return records;
}

if(!fs.existsSync(SOURCE)){
  console.error(`No existe ${path.basename(SOURCE)} en la raíz del repositorio.`);
  process.exit(1);
}

const wb=XLSX.readFile(SOURCE,{cellDates:false});
const records=parseListas(wb);
fs.mkdirSync(path.dirname(OUTPUT),{recursive:true});
fs.writeFileSync(OUTPUT,`window.LISTAS_AB_DATA=${JSON.stringify(records)};\n`,'utf8');
const companies={};
for(const r of records){const c=r['COMPAÑÍA']||'Sin IAFA';companies[c]=(companies[c]||0)+1;}
console.log(`LISTAS AB generadas: ${records.length} registros`);
console.log(companies);


// Capacitaciones: source of truth = editable CAPACITACIONES sheet only.
const CAP_SOURCE = path.join(ROOT, 'MAESTRO-CAPACITACIONES-IAFAS.xlsx');
const CAP_OUTPUT = path.join(ROOT, 'static', 'capacitaciones-maestro.js');
function parseCapacitaciones(wb){
  const wsName=wb.SheetNames.find(n=>['CAPACITACIONES','CAPAS 2026'].includes(norm(n)));
  if(!wsName) throw new Error('No se encontró la hoja CAPACITACIONES en el maestro.');
  const rows=rowsFromSheet(wb.Sheets[wsName]);
  let hi=-1, mapping={};
  for(let i=0;i<Math.min(rows.length,20);i++){
    const m={}; rows[i].forEach((v,j)=>m[norm(v)]=j);
    if(m['ID']!==undefined && (m['IAFA']!==undefined||m['IAFAS']!==undefined) && m['PREGUNTA O SITUACION']!==undefined && (m['RESPUESTA / REGLA']!==undefined||m['RESPUESTA/REGLA']!==undefined)){hi=i;mapping=m;break;}
  }
  if(hi<0) throw new Error('La hoja CAPACITACIONES no tiene los encabezados esperados.');
  const cell=(row,name)=>String(row[mapping[norm(name)]]??'').trim();
  const out=[];
  for(const row of rows.slice(hi+1)){
    const estado=norm(cell(row,'Estado'));
    const respuesta=cell(row,'Respuesta / Regla')||cell(row,'RESPUESTA/REGLA');
    if(!respuesta || ['INACTIVO','BORRADOR','ELIMINADO','REVISION'].includes(estado)) continue;
    const iafa=cell(row,'IAFA')||cell(row,'IAFAS')||'Institucional', producto=cell(row,'SUB_IAFA')||cell(row,'Producto')||'General', tema=cell(row,'Tema')||'General';
    const pregunta=cell(row,'Pregunta o situación')||tema, accion=cell(row,'Qué hacer'), fuente=cell(row,'Fuente')||'Maestro de Capacitaciones IAFAS';
    const pagina=cell(row,'Página')||'-', link=cell(row,'Link');
    out.push({id:cell(row,'ID')||`CAP-${String(out.length+1).padStart(5,'0')}`,tipo_registro:'CAPACITACION',iafas:iafa,producto,sub_iafa:producto,grupo:tema,categoria:tema,tema,pregunta,respuesta,resumen:respuesta,accion,decision:accion,revisar:'',alerta:'',alertas:'',fuente,pagina,pagelink:pagina,pdf:'',link,archivo_fuente:'',keywords:[iafa,producto,tema,pregunta,respuesta,accion,fuente,link].join(' '),aliases:'',origen_maestro:'CAPACITACIONES'});
  }
  if(!out.length) throw new Error('No hay registros activos publicables en CAPACITACIONES.');
  return out;
}
if(fs.existsSync(CAP_SOURCE)){
  const capWb=XLSX.readFile(CAP_SOURCE,{cellDates:false});
  const capRecords=parseCapacitaciones(capWb);
  fs.writeFileSync(CAP_OUTPUT,`window.CAPACITACIONES_MAESTRO=${JSON.stringify(capRecords)};\n`,'utf8');
  console.log(`CAPACITACIONES generadas desde maestro: ${capRecords.length} registros activos`);
}else{
  console.warn('No existe MAESTRO-CAPACITACIONES-IAFAS.xlsx; se conserva la base estática existente.');
}


// Honorarios: source of truth = HONORARIOS-MEDICOS-ACTUALIZADO.xlsx
const HON_SOURCE = path.join(ROOT, 'HONORARIOS-MEDICOS-ACTUALIZADO.xlsx');
const HON_OUTPUT = path.join(ROOT, 'static', 'honorarios-data.js');
const HON_COMPANIES = {'Pacífico':'PACIFICO','Rímac':'RIMAC','Mapfre':'MAPFRE','Sanitas':'SANITAS','La Positiva':'POSITIVA','Garantía de Salud':'GGSS'};
function parseHonorarios(wb){
  const wsName=wb.SheetNames.find(n=>norm(n)==='HONORARIOS MEDICOS')||wb.SheetNames[0];
  const rows=rowsFromSheet(wb.Sheets[wsName]);
  if(!rows.length) throw new Error('El maestro de Honorarios está vacío.');
  const headers={};rows[0].forEach((v,j)=>headers[norm(v)]=j);
  for(const h of ['GRUPO','PROFAT','DESCRIPCION_REFERENCIAL','UNIDAD'])if(headers[h]===undefined)throw new Error(`Falta la columna ${h} en el maestro de Honorarios.`);
  const out=[], ratios={};Object.keys(HON_COMPANIES).forEach(k=>ratios[k]=[]);let zero=0,blank=0;const seen=new Set();let duplicates=0;
  for(const row of rows.slice(1)){
    // Solo Grupo 13: Honorarios Medicos Generales y Otros. Se excluyen servicios, laboratorio, imagenes, consultas y paquetes.
    const grupo=String(row[headers.GRUPO]??'').trim();
    if(!['13','57','58'].includes(grupo))continue;
    const profat=String(row[headers.PROFAT]??'').trim(), nombre=String(row[headers.DESCRIPCION_REFERENCIAL]??'').trim();if(!profat||!nombre)continue;
    if(seen.has(profat))duplicates++;else seen.add(profat);
    const rawU=row[headers.UNIDAD];const units=Number(rawU||0)||0;if(rawU===''||rawU==null)blank++;else if(units===0)zero++;
    const tarifas={};
    for(const [label,col] of Object.entries(HON_COMPANIES)){const j=headers[norm(col)];const v=j===undefined?0:(Number(row[j]||0)||0);tarifas[label]=v;if(units>0&&v>1)ratios[label].push(v/units);}
    out.push({grupo:Number(grupo),codigo:profat,profat,nombre,unidades:units,tarifas,fuente:'HONORARIOS-MEDICOS-ACTUALIZADO.xlsx · PROFAT / DESCRIPCION_REFERENCIAL / UNIDAD'});
  }
  const factors={};for(const [label,vals] of Object.entries(ratios)){const count={};for(const v of vals){const k=(Math.round(v*10)/10).toFixed(1);count[k]=(count[k]||0)+1;}const top=Object.entries(count).sort((a,b)=>b[1]-a[1])[0];factors[label]=top?Number(top[0]):null;}
  return {records:out,factors,meta:{source:'HONORARIOS-MEDICOS-ACTUALIZADO.xlsx · HONORARIOS MEDICOS',count:out.length,zero_units:zero,blank_units:blank,duplicates}};
}
if(fs.existsSync(HON_SOURCE)){
  const hwb=XLSX.readFile(HON_SOURCE,{cellDates:false});const parsed=parseHonorarios(hwb);
  const rules={anestesiologo:30,ayudante1:25,ayudanteOtros:15,instrumentista:6,perfusionista:15,nocturnoFeriado:20,laparoscopica:50,complejidadMax:25,luxofractura:30,injertoOseo:50,anestesiaMinUnidades:15};
  fs.writeFileSync(HON_OUTPUT,`window.HONORARIOS_PROCEDIMIENTOS=${JSON.stringify(parsed.records)};\nwindow.HONORARIOS_REGLAS=${JSON.stringify(rules)};\nwindow.HONORARIOS_FACTORES_BASE=${JSON.stringify(parsed.factors)};\nwindow.HONORARIOS_CATALOGO_META=${JSON.stringify(parsed.meta)};\n`,'utf8');
  console.log(`HONORARIOS generados: ${parsed.records.length} registros · UNIDAD 0: ${parsed.meta.zero_units} · vacía: ${parsed.meta.blank_units}`);
}else console.warn('No existe HONORARIOS-MEDICOS-ACTUALIZADO.xlsx; se conserva la base estática existente.');

// Exclusiones: regenerate from the six approved columns on every build.
const EXC_SOURCE=path.join(ROOT,'EXCLUSIONES CIAS.xlsx');
if(fs.existsSync(EXC_SOURCE)){
 const ew=XLSX.readFile(EXC_SOURCE);const rows=XLSX.utils.sheet_to_json(ew.Sheets[ew.SheetNames[0]],{defval:'',raw:false});
 const keys=['IAFA','Concepto','Clasificación','Segmentación','Excepción de la Exclusión','PDF fuente'];
 for(const key of keys)if(!rows.length||!(key in rows[0]))throw new Error('Exclusiones: falta columna '+key);
 const data=rows.map(r=>Object.fromEntries(keys.map(k=>[k,String(r[k]??'').trim()]))).filter(r=>r.IAFA&&r.Concepto);
 if(!data.length)throw new Error('Exclusiones: fuente vacía');
 const code='// Exclusiones generadas desde EXCLUSIONES CIAS.xlsx\n(function(){const rows='+JSON.stringify(data)+';window.EXCLUSIONES_IAFAS=rows.map((r,i)=>({...r,id:`EXC-${String(i+1).padStart(4,"0")}`,iafas:r.IAFA,grupo:r.Concepto,tipo:r["Clasificación"],resumen:r.Concepto,regla:r["Excepción de la Exclusión"],keywords:[r.IAFA,r.Concepto,r["Clasificación"],r["Segmentación"],r["Excepción de la Exclusión"],r["PDF fuente"]].join(" ")}));window.EXCLUSIONES_SOURCE_COUNT=rows.length;})();\n';
 fs.writeFileSync(path.join(ROOT,'static','exclusiones-data.js'),code,'utf8');
 console.log(`EXCLUSIONES generadas: ${data.length} registros`);
}

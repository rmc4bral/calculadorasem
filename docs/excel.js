// Balance en gramos enteros. El historial visible incluye una fila por conversión.
function stockWorkbook(history,visible,from,to,now,selection){
 const grainTotals=new Map(),varieties=new Map()
 const cutoff=new Date(to+'T00:00:00')
 cutoff.setDate(cutoff.getDate()+1)
 const included=r=>new Date(r.at)<cutoff&&new Date(r.at)<=now
 function post(map,id,labels,r,opening){
  if(!map.has(id))map.set(id,{labels,amounts:Array(8).fill(0)})
  const a=map.get(id).amounts
  if(opening)a[0]+=r.transfer?0:r.g
  else if(r.transfer)a[3]+=r.g
  else if(r.g>0)a[r.treated?2:1]+=r.g
  else a[4]-=r.g
  if(r.transfer)a[5]-=r.g
  a[r.treated?6:5]+=r.g
  a[7]=a[5]+a[6]
 }
 for(const r of history){
  if(!included(r))continue
  const opening=from&&localDay(new Date(r.at))<from
  post(grainTotals,r.grain,[r.grain],r,opening)
  post(varieties,Inventory.key({...r,treated:false}),[r.grain,r.name],r,opening)
 }
 const date=s=>s.split('-').reverse().join('/')
 const period=(from?'Desde '+date(from):'Desde el inicio')+'   /   Hasta '+date(to<localDay(now)?to:localDay(now))+'   /   Generado '+now.toLocaleString('es-AR',{hourCycle:'h23'})
 function balance(name,labels,map){
  const data=[...map.values()].sort((a,b)=>a.labels.join(' ').localeCompare(b.labels.join(' '),'es'))
  return {name,caption:'Balance por '+name.toLowerCase()+' (kg)',period,
   note:'Saldo inicial + total ingresos − despachos = stock al cierre. La conversión pasa de cruda a inoculada.',
   headers:[...labels,'Saldo inicial','Ingreso cruda','Ingreso inoculada','Total ingresos','Convertido','Despachos','Stock cruda','Stock inoculada','Stock al cierre'],
   firstAmount:labels.length,data:data.map(({labels,amounts})=>[...labels,...amounts.slice(0,3).map(g=>g/1000),(amounts[1]+amounts[2])/1000,...amounts.slice(3).map(g=>g/1000)])}
 }
 const details=visible.filter(included).map(r=>{
  const d=new Date(r.at)
  const day=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000+25569
  const time=(d.getHours()*3600+d.getMinutes()*60+d.getSeconds())/86400
  return [day,time,movement(r),r.order?.root,r.order?.no,r.grain,r.name,stateLabel(r),r.farm,r.lot,r.contractor,r.operator,r.sender,
   !r.transfer&&r.g>0?r.g/1000:null,r.transfer?r.g/1000:null,r.g<0?-r.g/1000:null]
 })
 return excelPackage([balance('Granos',['Grano'],grainTotals),balance('Variedades',['Grano','Variedad'],varieties),
  {name:'Movimientos',caption:'Movimientos (kg)',period,note:'Filtros del detalle: '+(selection||'Todos')+'. Los balances incluyen todos los movimientos hasta el corte.',
   headers:['Fecha','Hora','Movimiento','Orden','Hoja','Grano','Variedad','Estado','Campo','Lote','Contratista','Tolvero','Despachante','Ingresos','Convertido','Despachos'],
   firstAmount:13,data:details}])
}

// XLSX sin dependencias externas. Los textos del usuario siempre son cadenas literales.
function excelPackage(sheets){
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const xml=s=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const files={}
 const relationships=entries=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+entries.map(([type,path],i)=>
  '<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>'
 const types=[]
 function part(path,type,body){
  types.push('<Override PartName="/xl/'+path+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>')
  files['xl/'+path]=body
 }
 files['_rels/.rels']=relationships([['officeDocument','xl/workbook.xml']])
 files['xl/_rels/workbook.xml.rels']=relationships([...sheets.map((_,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']),['styles','styles.xml']])
 part('workbook.xml','sheet.main','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(({name},i)=>
  '<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets><calcPr fullCalcOnLoad="1"/></workbook>')
 // Sólo formatos de fecha y hora. Sin bandas, fondos ni estilos de tabla.
 part('styles.xml','styles','<styleSheet xmlns="'+main+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>'+
  '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'+
  '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="3">'+[0,164,21].map(n=>'<xf numFmtId="'+n+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>').join('')+
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
 const col=i=>String.fromCharCode(65+i)
 sheets.forEach(({name,caption,period,note,headers,firstAmount,data},index)=>{
  const id=index+1,last=col(headers.length-1),end=Math.max(1,data.length)+4
  const sums=headers.map(()=>0)
  const widths=headers.map(h=>Math.max(13,h.length+6))
  const lines=[]
  function row(n,cells){
   lines.push('<row r="'+n+'">'+cells.map((v,i)=>{
    const addr=col(i)+n
    if(v==null)return ''
    if(typeof v==='number'){
     if(i>=firstAmount)sums[i]+=Math.round(v*1000)
     const style=name==='Movimientos'&&i<2?i+1:0
     return '<c r="'+addr+'" s="'+style+'"><v>'+v+'</v></c>'
    }
    if(n>4)widths[i]=Math.min(55,Math.max(widths[i],v.length+3))
    return '<c r="'+addr+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'
   }).join('')+'</row>')
  }
  row(1,[caption]);row(2,[period]);row(3,[note]);row(4,headers)
  data.forEach((r,i)=>row(i+5,r))
  if(!data.length)row(5,[])
  const totals=headers.map((h,i)=>{
   const c=col(i),addr=c+(end+1)
   if(!i)return '<c r="'+addr+'" t="inlineStr"><is><t>Total</t></is></c>'
   if(i<firstAmount)return ''
   return '<c r="'+addr+'"><f>SUBTOTAL(109,'+c+'5:'+c+end+')</f><v>'+sums[i]/1000+'</v></c>'
  })
  lines.push('<row r="'+(end+1)+'">'+totals.join('')+'</row>')
  const columns=widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')
  part('worksheets/sheet'+id+'.xml','worksheet','<worksheet xmlns="'+main+'" xmlns:r="'+rel+'">'+
   '<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
   '<cols>'+columns+'</cols><sheetData>'+lines.join('')+'</sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>')
  files['xl/worksheets/_rels/sheet'+id+'.xml.rels']=relationships([['table','../tables/table'+id+'.xml']])
  const fields=headers.map((h,i)=>'<tableColumn id="'+(i+1)+'" name="'+xml(h)+'"'+(!i?' totalsRowLabel="Total"':i>=firstAmount?' totalsRowFunction="sum"':'')+'/>')
  part('tables/table'+id+'.xml','table','<table xmlns="'+main+'" id="'+id+'" name="Tbl'+name+'" displayName="Tbl'+name+'" ref="A4:'+last+(end+1)+'" totalsRowCount="1" totalsRowShown="1">'+
   '<autoFilter ref="A4:'+last+end+'"/><tableColumns count="'+headers.length+'">'+fields.join('')+'</tableColumns><tableStyleInfo showFirstColumn="0" showLastColumn="0" showRowStripes="0" showColumnStripes="0"/></table>')
 })
 files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types.join('')+'</Types>'
 return zipWorkbook(files)
}

// Contenedor ZIP sin compresión para generar el archivo localmente.
function zipWorkbook(files){
 const encoder=new TextEncoder(),parts=[],directory=[]
 const crcTable=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
 })
 const u16=n=>[n&255,(n>>>8)&255]
 const u32=n=>[...u16(n),...u16(n>>>16)]
 let offset=0,size=0
 for(const [path,xml] of Object.entries(files)){
  const name=encoder.encode(path),body=encoder.encode(xml)
  let crc=-1
  for(const b of body)crc=(crc>>>8)^crcTable[(crc^b)&255]
  const common=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(body.length),...u32(body.length),...u16(name.length),0,0]
  const header=new Uint8Array([80,75,3,4,...common,...name])
  const entry=new Uint8Array([80,75,1,2,20,0,...common,0,0,0,0,0,0,0,0,0,0,...u32(offset),...name])
  parts.push(header,body)
  directory.push(entry)
  size+=entry.length
  offset+=header.length+body.length
 }
 const count=u16(directory.length)
 return new Blob([...parts,...directory,new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...u32(size),...u32(offset),0,0])])
}

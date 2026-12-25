import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { store } from './store.js';
import { buildWorkspace } from './versioningService.js';
import { orderedPeriods, occurrenceSlots } from './schedulingEngine.js';
import { calculateTimes } from './timetableEngine.js';

const FOOTER = 'Made By : Victor Dev';
function activeDays(workspace){ return (workspace.days||[]).filter(d=>d.enabled!==false).sort((a,b)=>(a.dayOfWeek||0)-(b.dayOfWeek||0)); }

function esc(s='') { return String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function fmtDate(d=new Date()) { return new Date(d).toLocaleDateString('en-GB', { year:'numeric', month:'short', day:'2-digit', timeZone:'Africa/Kigali' }); }
function nowIso() { return new Date().toISOString(); }

function byId(arr, id) { return (arr || []).find((x) => String(x.id || x._id) === String(id)); }
function nameOf(arr, id, key='name') { return byId(arr, id)?.[key] || byId(arr, id)?.fullName || ''; }

export async function resolveReportWorkspace(tenantId, { timetableId, versionId, version, source='published' }) {
  let snapshot = null;
  let meta = { source, timetableId: timetableId || null, version: null, versionId: null, status: 'draft', name: '', academicPeriod: '', publishedAt: null };
  if (versionId) {
    const v = await store.getVersion(tenantId, versionId);
    if (!v) return { error: 'Published version not found', status: 404 };
    snapshot = v.snapshot; meta = { ...meta, source:'published', timetableId:v.timetableId, version:v.version, versionId:v._id, status:'published', name:v.name, academicPeriod:v.academicPeriod||snapshot?.academicPeriod||'', publishedAt:v.publishedAt };
  } else if (timetableId && version != null) {
    const v = await store.getVersionByNumber(tenantId, timetableId, version);
    if (!v) return { error: 'Published version not found', status: 404 };
    snapshot = v.snapshot; meta = { ...meta, source:'published', timetableId:v.timetableId, version:v.version, versionId:v._id, status:'published', name:v.name, academicPeriod:v.academicPeriod||snapshot?.academicPeriod||'', publishedAt:v.publishedAt };
  } else if (timetableId) {
    const tt = await store.getTimetable(tenantId, timetableId);
    if (!tt) return { error: 'Timetable not found', status: 404 };
    if (source === 'published') {
      const published = tt.publishedVersion ? await store.getVersionByNumber(tenantId, timetableId, tt.publishedVersion) : (await store.listVersions(tenantId, timetableId))[0];
      if (!published) return { error: 'No published version found for this timetable', status: 404 };
      snapshot = published.snapshot; meta = { ...meta, source:'published', timetableId, version:published.version, versionId:published._id, status:'published', name:published.name, academicPeriod:published.academicPeriod||snapshot?.academicPeriod||'', publishedAt:published.publishedAt };
    } else {
      snapshot = await buildWorkspace(tenantId, tt); meta = { ...meta, source:'draft', timetableId, version:tt.version||1, status:tt.status||'draft', name:tt.name, academicPeriod:tt.academicPeriod||'' };
    }
  } else {
    const tts = (await store.listTimetables(tenantId)).filter((t)=>!t.archived);
    const tt = tts[0];
    if (!tt) return { error: 'No timetable found', status: 404 };
    return resolveReportWorkspace(tenantId, { timetableId: String(tt._id), source });
  }
  const ws = { ...snapshot };
  const calculated = calculateTimes(ws).timetable;
  return { workspace: { ...ws, ...calculated, periods: calculated.periods, breaks: calculated.breaks }, meta };
}

function periodSlots(workspace) {
  const periods = orderedPeriods(workspace);
  const breaks = (workspace.breaks || []).map((b) => ({ ...b, kind:'break' }));
  const byAfter = new Map();
  for (const b of breaks) { const k = b.afterPeriodId || '__start__'; byAfter.set(k, [...(byAfter.get(k)||[]), b]); }
  const rows = [];
  for (const b of (byAfter.get('__start__')||[])) rows.push({ kind:'break', id:b.id, label:b.title, startTime:b.startTime, endTime:b.endTime, durationMinutes:b.durationMinutes });
  for (const p of periods) {
    rows.push({ kind:'period', id:p.id, label:p.name, startTime:p.startTime, endTime:p.endTime, durationMinutes:p.durationMinutes, period:p });
    for (const b of (byAfter.get(p.id)||[])) rows.push({ kind:'break', id:b.id, label:b.title, startTime:b.startTime, endTime:b.endTime, durationMinutes:b.durationMinutes });
  }
  return rows;
}

function occAt(workspace, classId, dayId, periodId) {
  return (workspace.occurrences || []).find((o) => String(o.classId)===String(classId) && String(o.dayId)===String(dayId) && occurrenceSlots(o, workspace).includes(`${dayId}:${periodId}`));
}
function occAtTeacher(workspace, teacherId, dayId, periodId) {
  return (workspace.occurrences || []).find((o) => String(o.teacherId)===String(teacherId) && String(o.dayId)===String(dayId) && occurrenceSlots(o, workspace).includes(`${dayId}:${periodId}`));
}
function occAtRoom(workspace, roomId, dayId, periodId) {
  return (workspace.occurrences || []).find((o) => String(o.roomId)===String(roomId) && String(o.dayId)===String(dayId) && occurrenceSlots(o, workspace).includes(`${dayId}:${periodId}`));
}

function cellText(ws, occ, type, options) {
  if (!occ) return { main:'', sub:'', room:'', teacher:'' };
  const subj = byId(ws.subjects, occ.subjectId);
  const teacher = byId(ws.teachers, occ.teacherId);
  const room = byId(ws.rooms, occ.roomId);
  const cls = byId(ws.classes, occ.classId);
  const code = subj?.code ? ` (${subj.code})` : '';
  const subjectLabel = `${subj?.name || byId(ws.activities, occ.activityId)?.name || 'Activity'}${options.showSubjectCodes && code ? code : ''}`;
  if (type === 'class') return { main:subjectLabel, sub: options.showTeacherNames ? (teacher?.fullName || 'Unassigned teacher') : '', room: options.showRoomNames ? (room?.name || '') : '', teacher: teacher?.fullName || '' };
  if (type === 'teacher') return { main:subjectLabel, sub: cls?.name || '', room: options.showRoomNames ? (room?.name || '') : '', teacher: teacher?.fullName || '' };
  return { main:subjectLabel, sub: cls?.name || '', room: options.showTeacherNames ? (teacher?.fullName || '') : '', teacher: teacher?.fullName || '' };
}

export function buildReportModel(workspace, meta, params={}) {
  const options = {
    showTeacherNames: params.showTeacherNames !== 'false' && params.showTeacherNames !== false,
    showRoomNames: params.showRoomNames !== 'false' && params.showRoomNames !== false,
    showSubjectCodes: params.showSubjectCodes === 'true' || params.showSubjectCodes === true,
    showPeriodNumbers: params.showPeriodNumbers !== 'false' && params.showPeriodNumbers !== false,
    showBreaks: params.showBreaks !== 'false' && params.showBreaks !== false,
    orientation: params.orientation === 'portrait' ? 'portrait' : 'landscape',
    pageSize: params.pageSize || 'A4',
    color: params.color !== 'false' && params.color !== false,
  };
  const days = activeDays(workspace);
  const rows = periodSlots(workspace).filter((r) => options.showBreaks || r.kind !== 'break');
  const classes = (workspace.classes || []).filter((c) => c.status !== 'inactive');
  const teachers = (workspace.teachers || []).filter((t) => t.isActive !== false);
  const rooms = (workspace.rooms || []).filter((r) => r.isActive !== false);
  const subjects = workspace.subjects || [];
  const activities = workspace.occurrences || [];
  const titleMap = {
    school: 'Complete School Timetable',
    class: 'Class Timetable',
    teacher: 'Teacher Timetable',
    room: 'Room Timetable',
    subjects: 'Subject Report',
    workload: 'Teacher Workload Report',
    activities: 'Scheduled Activities Report',
    conflicts: 'Unscheduled & Conflict Report',
  };
  const type = params.type || 'school';
  const selectedClass = byId(classes, params.classId);
  const selectedTeacher = byId(teachers, params.teacherId);
  const selectedRoom = byId(rooms, params.roomId);
  const entityLabel = type==='class' ? (selectedClass?.name || 'All Classes') : type==='teacher' ? (selectedTeacher?.fullName || 'All Teachers') : type==='room' ? (selectedRoom?.name || 'All Rooms') : 'All School';

  const classTables = (type === 'class' && selectedClass ? [selectedClass] : classes).map((cls) => ({
    id: cls.id, title: `Class: ${cls.name}`, subtitle: cls.code || '',
    columns: ['Time', ...days.map((d)=>d.label)],
    rows: rows.map((row) => {
      if (row.kind === 'break') return { kind:'break', time:`${row.startTime||''}–${row.endTime||''}`, label: row.label, cells: days.map(()=>({ text: row.label, isBreak:true })) };
      return { kind:'period', time:`${row.startTime||''}–${row.endTime||''}`, label: row.label, cells: days.map((d) => {
        const occ = occAt(workspace, cls.id, d.id, row.id);
        const cell = cellText(workspace, occ, 'class', options);
        return { ...cell, color: options.color ? (byId(subjects, occ?.subjectId)?.color || byId(workspace.activities, occ?.activityId)?.color || '#EAF7EE') : '#F8FAFC', isEmpty: !occ };
      }) };
    }),
  }));

  const teacherTables = (type === 'teacher' && selectedTeacher ? [selectedTeacher] : teachers).map((t) => ({
    id: t._id, title: `Teacher: ${t.fullName}`, subtitle: t.code || '',
    columns: ['Time', ...days.map((d)=>d.label)],
    rows: rows.map((row) => {
      if (row.kind === 'break') return { kind:'break', time:`${row.startTime||''}–${row.endTime||''}`, label: row.label, cells: days.map(()=>({ text: row.label, isBreak:true })) };
      return { kind:'period', time:`${row.startTime||''}–${row.endTime||''}`, label: row.label, cells: days.map((d) => {
        const occ = occAtTeacher(workspace, t._id, d.id, row.id);
        const cell = cellText(workspace, occ, 'teacher', options);
        return { ...cell, color: options.color ? (byId(subjects, occ?.subjectId)?.color || '#EAF3FC') : '#F8FAFC', isEmpty: !occ };
      }) };
    }),
  }));

  const roomTables = (type === 'room' && selectedRoom ? [selectedRoom] : rooms).map((r) => ({
    id: r.id, title: `Room: ${r.name}`, subtitle: r.type || '',
    columns: ['Time', ...days.map((d)=>d.label)],
    rows: rows.map((row) => {
      if (row.kind === 'break') return { kind:'break', time:`${row.startTime||''}–${row.endTime||''}`, label: row.label, cells: days.map(()=>({ text: row.label, isBreak:true })) };
      return { kind:'period', time:`${row.startTime||''}–${row.endTime||''}`, label: row.label, cells: days.map((d) => {
        const occ = occAtRoom(workspace, r.id, d.id, row.id);
        const cell = cellText(workspace, occ, 'room', options);
        return { ...cell, color: options.color ? (byId(subjects, occ?.subjectId)?.color || '#F1EAFB') : '#F8FAFC', isEmpty: !occ };
      }) };
    }),
  }));

  const subjectRows = subjects.map((s) => {
    const occs = activities.filter((o)=>String(o.subjectId)===String(s._id));
    const teacherNames = [...new Set(occs.map((o)=>nameOf(teachers,o.teacherId,'fullName')).filter(Boolean))];
    const classNames = [...new Set(occs.map((o)=>nameOf(classes,o.classId)).filter(Boolean))];
    return { subject:s.name, code:s.code||'', teachers:teacherNames.join(', '), classes:classNames.join(', '), weeklyPeriods:occs.length, occurrences:occs.length };
  });

  const workloadRows = teachers.map((t) => {
    const occs = activities.filter((o)=>String(o.teacherId)===String(t._id));
    const classNames = [...new Set(occs.map((o)=>nameOf(classes,o.classId)).filter(Boolean))];
    const subjectNames = [...new Set(occs.map((o)=>nameOf(subjects,o.subjectId)).filter(Boolean))];
    const unavailableDays = (t.availability?.unavailableDays || []).length;
    const unavailableSlots = (t.availability?.unavailableSlots || []).length;
    return { teacher:t.fullName, subjects:subjectNames.join(', '), classes:classNames.join(', '), weeklyPeriods:occs.length, availablePeriods: Math.max(0, days.length * orderedPeriods(workspace).length - unavailableSlots - occs.length), unavailable: `${unavailableDays} day(s), ${unavailableSlots} slot(s)` };
  });

  const activityRows = activities.map((o) => {
    const day = byId(days, o.dayId); const period = byId(orderedPeriods(workspace), o.startPeriodId);
    return { activity: nameOf(workspace.activities, o.activityId), subject:nameOf(subjects,o.subjectId), class:nameOf(classes,o.classId), teacher:nameOf(teachers,o.teacherId,'fullName'), room:nameOf(rooms,o.roomId), day:day?.label||'', start:o.startTime||period?.startTime||'', end:o.endTime||period?.endTime||'', duration:o.duration||1, status: o.teacherId ? 'Scheduled' : 'Unassigned teacher' };
  }).sort((a,b)=>`${a.day}${a.start}${a.class}`.localeCompare(`${b.day}${b.start}${b.class}`));

  const unscheduled = (workspace.activities || []).flatMap((a) => {
    const required = Math.max(0, Number(a.quantity||0) * Number(a.length||1));
    const scheduled = activities.filter((o)=>String(o.activityId)===String(a.id)).reduce((s,o)=>s+Number(o.duration||1),0);
    const remaining = required - scheduled;
    return remaining > 0 ? [{ activity:a.name, class:nameOf(classes,a.classId), subject:nameOf(subjects,a.subjectId), remainingPeriods:remaining, reason:'Required weekly periods not fully scheduled' }] : [];
  });

  return {
    type, title: titleMap[type] || 'Timetable Report', entityLabel, options,
    meta: { ...meta, generatedAt: nowIso(), generatedDate: fmtDate(new Date()), footer: FOOTER },
    days, rows, classes, teachers, rooms, subjects,
    classTables, teacherTables, roomTables,
    subjectRows, workloadRows, activityRows, unscheduled,
    summary: { classes: classes.length, teachers: teachers.length, rooms: rooms.length, activities: activities.length, unscheduled: unscheduled.length },
  };
}


function hexToRgb(hex='#EAF7EE') {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex||'').trim());
  if (!m) return [234,247,238];
  const n = parseInt(m[1],16); return [(n>>16)&255,(n>>8)&255,n&255];
}
function lightFill(doc, hex, alpha=0.18) {
  const [r,g,b]=hexToRgb(hex); doc.save().fillColor([r,g,b]).fillOpacity(alpha); return () => doc.restore();
}

export async function renderReportPdf(model) {
  const landscape = model.options.orientation !== 'portrait';
  const doc = new PDFDocument({ size: model.options.pageSize || 'A4', layout: landscape ? 'landscape' : 'portrait', margin: 28, bufferPages: true, info: { Title: model.title, Author: 'Victor Dev' } });
  const chunks=[]; doc.on('data', (c)=>chunks.push(c));
  const done = new Promise((resolve,reject)=>{ doc.on('end', ()=>resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  const pageWidth = () => doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const drawHeader = (subtitle='') => {
    doc.fillColor('#0F172A').fontSize(16).font('Helvetica-Bold').text('SMART BELL SYSTEM', { align:'center' });
    doc.moveDown(0.15);
    doc.fontSize(12).font('Helvetica-Bold').text(model.title, { align:'center' });
    doc.fontSize(9).font('Helvetica').fillColor('#334155').text([model.entityLabel, model.meta.academicPeriod ? `Academic Period: ${model.meta.academicPeriod}` : null, `Timetable: ${model.meta.name || 'Untitled'}`, `Version: ${model.meta.source === 'published' ? `Published v${model.meta.version ?? '-'}` : `Draft v${model.meta.version ?? '-'}`}`].filter(Boolean).join('   •   '), { align:'center' });
    if (subtitle) { doc.moveDown(0.15); doc.fontSize(10).fillColor('#065F46').font('Helvetica-Bold').text(subtitle, { align:'center' }); }
    doc.moveDown(0.5);
    doc.moveTo(doc.page.margins.left, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).strokeColor('#CBD5E1').lineWidth(0.7).stroke();
    doc.moveDown(0.5);
  };

  const drawFooterOnAllPages = () => {
    const range = doc.bufferedPageRange();
    const total = range.count;
    for (let i=0;i<total;i++) {
      doc.switchToPage(range.start + i);
      const y = doc.page.height - doc.page.margins.bottom + 8;
      doc.save();
      doc.moveTo(doc.page.margins.left, y-4).lineTo(doc.page.width-doc.page.margins.right, y-4).strokeColor('#CBD5E1').lineWidth(0.5).stroke();
      doc.fontSize(8).fillColor('#334155').font('Helvetica').text(FOOTER, doc.page.margins.left, y, { lineBreak:false });
      doc.text(`Generated: ${model.meta.generatedDate}`, doc.page.margins.left, y, { width: pageWidth(), align:'center', lineBreak:false });
      doc.text(`Page ${i+1} of ${total}`, doc.page.margins.left, y, { width: pageWidth(), align:'right', lineBreak:false });
      doc.restore();
    }
  };

  const ensureSpace = (height, subtitle='') => {
    const bottom = doc.page.height - doc.page.margins.bottom - 24;
    if (doc.y + height > bottom) { doc.addPage(); drawHeader(subtitle); }
  };

  const drawTable = ({ columns, rows }, subtitle='') => {
    const width = pageWidth();
    const timeW = Math.max(82, Math.min(110, width * 0.16));
    const otherW = (width - timeW) / Math.max(1, columns.length - 1);
    const widths = columns.map((_, i) => i === 0 ? timeW : otherW);
    const x0 = doc.page.margins.left;

    const drawRow = (cells, opts={}) => {
      const h = opts.height || Math.max(24, ...cells.map((c, i) => doc.heightOfString(String(c.text||''), { width: widths[i]-8, align: opts.align || 'left' }) + 8));
      ensureSpace(h + 4, subtitle);
      let x = x0;
      cells.forEach((cell, i) => {
        const fill = cell.fill || (opts.header ? '#0F766E' : (opts.break ? '#F1F5F9' : '#FFFFFF'));
        doc.save(); doc.rect(x, doc.y, widths[i], h).fillAndStroke(fill, '#CBD5E1'); doc.restore();
        doc.fillColor(opts.header ? '#FFFFFF' : '#0F172A').font('Helvetica-Bold', opts.header ? 8.5 : 7.5).font(opts.header ? 'Helvetica-Bold' : (cell.bold ? 'Helvetica-Bold':'Helvetica'));
        const text = String(cell.text || '');
        doc.text(text, x + 4, doc.y + 4, { width: widths[i]-8, height: h-8, align: opts.align || (i===0?'center':'left') });
        if (cell.sub) { doc.font('Helvetica').fontSize(6.5).fillColor('#334155').text(String(cell.sub), x+4, doc.y + 4 + 10, { width: widths[i]-8, height: h-14, align:'left' }); }
        x += widths[i];
      });
      doc.y += h;
    };

    drawRow(columns.map((c)=>({ text:c })), { header:true, align:'center', height: 24 });
    for (const row of rows) {
      if (row.kind === 'break') {
        drawRow([{ text: row.time, bold:true }, { text: row.label, sub: 'Break period' }, ...Array(Math.max(0, columns.length-2)).fill({ text:'' })].slice(0, columns.length), { break:true, height: 22, align:'left' });
        continue;
      }
      ensureSpace(34, subtitle);
      const y = doc.y; let x=x0; const h = 34;
      // time cell
      doc.save(); doc.rect(x,y,widths[0],h).fillAndStroke('#F8FAFC','#CBD5E1'); doc.restore();
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(7.2).text(row.label, x+4, y+4, { width:widths[0]-8, align:'center' });
      doc.font('Helvetica').fontSize(6.8).fillColor('#334155').text(row.time, x+4, y+16, { width:widths[0]-8, align:'center' });
      x += widths[0];
      row.cells.forEach((cell, idx) => {
        const fill = cell.isEmpty ? '#FFFFFF' : (model.options.color ? cell.color || '#ECFDF5' : '#F8FAFC');
        doc.save(); doc.rect(x,y,widths[idx+1],h).fillAndStroke(fill,'#CBD5E1'); doc.restore();
        if (!cell.isEmpty) {
          doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(7.2).text(String(cell.main||''), x+4, y+4, { width:widths[idx+1]-8, height:12, ellipsis:true });
          const sub = [cell.sub, cell.room].filter(Boolean).join(' · ');
          if (sub) doc.font('Helvetica').fontSize(6.2).fillColor('#334155').text(sub, x+4, y+17, { width:widths[idx+1]-8, height:14, ellipsis:true });
        }
        x += widths[idx+1];
      });
      doc.y = y + h;
    }
  };

  const drawSimpleTable = (headers, rows, subtitle='') => {
    const width = pageWidth();
    const widths = headers.map((h)=>Math.max(50, Math.floor(width / headers.length)));
    widths[widths.length-1] += width - widths.reduce((a,b)=>a+b,0);
    const x0 = doc.page.margins.left;
    const rowH = (cells, header=false) => Math.max(header?22:20, ...cells.map((c,i)=>doc.heightOfString(String(c||''),{width:widths[i]-8}) + 8));
    const draw = (cells, header=false) => {
      const h=rowH(cells,header); ensureSpace(h+2, subtitle); let x=x0;
      cells.forEach((c,i)=>{ doc.save(); doc.rect(x,doc.y,widths[i],h).fillAndStroke(header?'#0F766E':'#FFFFFF','#CBD5E1'); doc.restore(); doc.fillColor(header?'#FFFFFF':'#0F172A').font(header?'Helvetica-Bold':'Helvetica').fontSize(header?8:7.3).text(String(c||''), x+4, doc.y+4, {width:widths[i]-8, height:h-8}); x+=widths[i]; });
      doc.y += h;
    };
    draw(headers,true); rows.forEach((r)=>draw(r,false)); if (!rows.length) draw(headers.map((_,i)=> i===0?'No data':''));
  };

  drawHeader();
  if (model.type === 'school' || model.type === 'class') {
    model.classTables.forEach((table, idx) => { if (idx>0) { doc.addPage(); drawHeader(table.title); } else { doc.font('Helvetica-Bold').fontSize(10).fillColor('#065F46').text(table.title); doc.moveDown(0.2); } if (idx>0) { /* header drawn */ } drawTable(table, table.title); doc.moveDown(0.6); });
  } else if (model.type === 'teacher') {
    model.teacherTables.forEach((table, idx) => { if (idx>0) { doc.addPage(); drawHeader(table.title); } drawTable(table, table.title); doc.moveDown(0.6); });
  } else if (model.type === 'room') {
    model.roomTables.forEach((table, idx) => { if (idx>0) { doc.addPage(); drawHeader(table.title); } drawTable(table, table.title); doc.moveDown(0.6); });
  } else if (model.type === 'subjects') {
    drawSimpleTable(['Subject','Code','Qualified/Assigned Teachers','Assigned Classes','Weekly Periods'], model.subjectRows.map(r=>[r.subject,r.code,r.teachers,r.classes,r.weeklyPeriods]));
  } else if (model.type === 'workload') {
    drawSimpleTable(['Teacher','Subjects','Classes','Weekly Periods','Available Slots','Unavailable'], model.workloadRows.map(r=>[r.teacher,r.subjects,r.classes,r.weeklyPeriods,r.availablePeriods,r.unavailable]));
  } else if (model.type === 'activities') {
    drawSimpleTable(['Activity','Subject','Class','Teacher','Room','Day','Start','End','Dur.','Status'], model.activityRows.map(r=>[r.activity,r.subject,r.class,r.teacher,r.room,r.day,r.start,r.end,r.duration,r.status]));
  } else if (model.type === 'conflicts') {
    drawSimpleTable(['Activity','Class','Subject','Remaining Periods','Reason'], model.unscheduled.map(r=>[r.activity,r.class,r.subject,r.remainingPeriods,r.reason]));
  }

  drawFooterOnAllPages();
  doc.end();
  return await done;
}


export async function renderReportXlsx(model) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Smart Bell System';
  wb.created = new Date();
  const addSheet = (name) => wb.addWorksheet(name.slice(0,31), { views:[{state:'frozen', ySplit:1}], pageSetup:{ orientation: model.options.orientation==='portrait'?'portrait':'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9 } });
  const styleHeader = (row) => { row.font = { bold:true, color:{argb:'FFFFFFFF'} }; row.fill = { type:'pattern', pattern:'solid', fgColor:{argb:'FF0F766E'} }; row.alignment = { vertical:'middle', horizontal:'center', wrapText:true }; row.height = 20; };
  const borders = { top:{style:'thin',color:{argb:'FFCBD5E1'}}, left:{style:'thin',color:{argb:'FFCBD5E1'}}, bottom:{style:'thin',color:{argb:'FFCBD5E1'}}, right:{style:'thin',color:{argb:'FFCBD5E1'}} };

  const addTableSheet = (name, table) => {
    const ws = addSheet(name);
    ws.addRow([model.title]);
    ws.mergeCells(1,1,1,table.columns.length);
    ws.getRow(1).font = { bold:true, size:14, color:{argb:'FF0F172A'} };
    ws.getRow(1).alignment = { horizontal:'center' };
    ws.addRow([`${model.entityLabel} | ${model.meta.name || ''} | ${model.meta.source==='published' ? `Published v${model.meta.version??'-'}` : `Draft v${model.meta.version??'-'}`} | Generated ${model.meta.generatedDate}`]);
    ws.mergeCells(2,1,2,table.columns.length);
    ws.getRow(2).alignment = { horizontal:'center' };
    ws.addRow([]);
    const header = ws.addRow(table.columns); styleHeader(header);
    header.eachCell((c)=>{ c.border=borders; });
    for (const row of table.rows) {
      if (row.kind === 'break') {
        const r = ws.addRow([row.time, row.label, ...Array(Math.max(0, table.columns.length-2)).fill('BREAK')]);
        r.eachCell((c)=>{ c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF1F5F9'}}; c.font={bold:true,color:{argb:'FF475569'}}; c.border=borders; c.alignment={vertical:'middle',horizontal:'center',wrapText:true}; });
        continue;
      }
      const r = ws.addRow([`${row.label}
${row.time}`, ...row.cells.map((c)=> c.isEmpty ? '' : [c.main,c.sub,c.room].filter(Boolean).join('\n'))]);
      r.height = 34;
      r.eachCell((c, idx)=>{ c.border=borders; c.alignment={vertical:'top',horizontal: idx===1?'center':'left', wrapText:true}; if (idx===1) c.font={bold:true}; });
      row.cells.forEach((c, i) => { const cell = r.getCell(i+2); if (!c.isEmpty && model.options.color && c.color) { const argb = 'FF' + String(c.color).replace('#','').toUpperCase(); if (/^FF[0-9A-F]{6}$/.test(argb)) cell.fill={type:'pattern',pattern:'solid',fgColor:{argb}}; } });
    }
    ws.columns = table.columns.map((c,i)=>({ width: i===0 ? 18 : Math.max(16, Math.floor(90/(table.columns.length-1))) }));
    ws.addRow([]);
    const foot = ws.addRow([FOOTER]); ws.mergeCells(foot.number,1,foot.number,table.columns.length); foot.getCell(1).alignment={horizontal:'center'}; foot.getCell(1).font={italic:true,color:{argb:'FF475569'}};
  };

  if (model.type === 'school' || model.type === 'class') model.classTables.forEach((t,i)=>addTableSheet(i===0?'School Timetable':`Class ${i+1}`, t));
  if (model.type === 'teacher') model.teacherTables.forEach((t,i)=>addTableSheet(`Teacher ${i+1}`.slice(0,31), t));
  if (model.type === 'room') model.roomTables.forEach((t,i)=>addTableSheet(`Room ${i+1}`.slice(0,31), t));
  if (model.type === 'school') {
    const ws = addSheet('Scheduled Activities'); const h=ws.addRow(['Activity','Subject','Class','Teacher','Room','Day','Start','End','Duration','Status']); styleHeader(h); h.eachCell(c=>c.border=borders);
    model.activityRows.forEach(r=>{ const row=ws.addRow([r.activity,r.subject,r.class,r.teacher,r.room,r.day,r.start,r.end,r.duration,r.status]); row.eachCell(c=>{c.border=borders; c.alignment={vertical:'top',wrapText:true};}); }); ws.columns=[{width:24},{width:18},{width:14},{width:20},{width:14},{width:12},{width:10},{width:10},{width:8},{width:18}];
    const uw=addSheet('Teacher Workload'); const uh=uw.addRow(['Teacher','Subjects','Classes','Weekly Periods','Available Slots','Unavailable']); styleHeader(uh); uh.eachCell(c=>c.border=borders); model.workloadRows.forEach(r=>{const row=uw.addRow([r.teacher,r.subjects,r.classes,r.weeklyPeriods,r.availablePeriods,r.unavailable]); row.eachCell(c=>{c.border=borders;c.alignment={wrapText:true,vertical:'top'};});}); uw.columns=[{width:22},{width:30},{width:24},{width:12},{width:12},{width:20}];
    const sw=addSheet('Subjects'); const sh=sw.addRow(['Subject','Code','Teachers','Classes','Weekly Periods']); styleHeader(sh); sh.eachCell(c=>c.border=borders); model.subjectRows.forEach(r=>{const row=sw.addRow([r.subject,r.code,r.teachers,r.classes,r.weeklyPeriods]); row.eachCell(c=>{c.border=borders;c.alignment={wrapText:true,vertical:'top'};});}); sw.columns=[{width:24},{width:10},{width:30},{width:30},{width:12}];
    const cw=addSheet('Unscheduled'); const ch=cw.addRow(['Activity','Class','Subject','Remaining Periods','Reason']); styleHeader(ch); ch.eachCell(c=>c.border=borders); (model.unscheduled.length?model.unscheduled:[{activity:'None',class:'',subject:'',remainingPeriods:0,reason:'No unscheduled activities'}]).forEach(r=>{const row=cw.addRow([r.activity,r.class,r.subject,r.remainingPeriods,r.reason]); row.eachCell(c=>{c.border=borders;});}); cw.columns=[{width:28},{width:16},{width:20},{width:14},{width:42}];
  }
  if (model.type === 'subjects') { const ws=addSheet('Subjects'); const h=ws.addRow(['Subject','Code','Teachers','Classes','Weekly Periods']); styleHeader(h); h.eachCell(c=>c.border=borders); model.subjectRows.forEach(r=>{const row=ws.addRow([r.subject,r.code,r.teachers,r.classes,r.weeklyPeriods]); row.eachCell(c=>c.border=borders);}); ws.columns=[{width:24},{width:10},{width:32},{width:32},{width:12}]; }
  if (model.type === 'workload') { const ws=addSheet('Teacher Workload'); const h=ws.addRow(['Teacher','Subjects','Classes','Weekly Periods','Available Slots','Unavailable']); styleHeader(h); h.eachCell(c=>c.border=borders); model.workloadRows.forEach(r=>{const row=ws.addRow([r.teacher,r.subjects,r.classes,r.weeklyPeriods,r.availablePeriods,r.unavailable]); row.eachCell(c=>c.border=borders);}); ws.columns=[{width:24},{width:30},{width:24},{width:12},{width:12},{width:20}]; }
  if (model.type === 'activities') { const ws=addSheet('Scheduled Activities'); const h=ws.addRow(['Activity','Subject','Class','Teacher','Room','Day','Start','End','Duration','Status']); styleHeader(h); h.eachCell(c=>c.border=borders); model.activityRows.forEach(r=>{const row=ws.addRow([r.activity,r.subject,r.class,r.teacher,r.room,r.day,r.start,r.end,r.duration,r.status]); row.eachCell(c=>c.border=borders);}); ws.columns=[{width:24},{width:18},{width:14},{width:20},{width:14},{width:12},{width:10},{width:10},{width:10},{width:18}]; }
  if (model.type === 'conflicts') { const ws=addSheet('Unscheduled'); const h=ws.addRow(['Activity','Class','Subject','Remaining Periods','Reason']); styleHeader(h); h.eachCell(c=>c.border=borders); (model.unscheduled.length?model.unscheduled:[{activity:'None',class:'',subject:'',remainingPeriods:0,reason:'No unscheduled activities'}]).forEach(r=>{const row=ws.addRow([r.activity,r.class,r.subject,r.remainingPeriods,r.reason]); row.eachCell(c=>c.border=borders);}); ws.columns=[{width:28},{width:16},{width:20},{width:14},{width:42}]; }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export function renderReportCsv(model) {
  const rows = [];
  const push = (...cols) => rows.push(cols.map((v)=>`"${String(v ?? '').replaceAll('"','""')}"`).join(','));
  push('Report', model.title); push('Timetable', model.meta.name || ''); push('Version', model.meta.source==='published' ? `Published v${model.meta.version??''}` : `Draft v${model.meta.version??''}`); push('Generated', model.meta.generatedDate); push('Footer', FOOTER); push('');
  if (model.type === 'subjects') { push('Subject','Code','Teachers','Classes','Weekly Periods'); model.subjectRows.forEach(r=>push(r.subject,r.code,r.teachers,r.classes,r.weeklyPeriods)); }
  else if (model.type === 'workload') { push('Teacher','Subjects','Classes','Weekly Periods','Available Slots','Unavailable'); model.workloadRows.forEach(r=>push(r.teacher,r.subjects,r.classes,r.weeklyPeriods,r.availablePeriods,r.unavailable)); }
  else if (model.type === 'activities' || model.type === 'school' || model.type === 'class' || model.type === 'teacher' || model.type === 'room') { push('Activity','Subject','Class','Teacher','Room','Day','Start','End','Duration','Status'); model.activityRows.forEach(r=>push(r.activity,r.subject,r.class,r.teacher,r.room,r.day,r.start,r.end,r.duration,r.status)); }
  else if (model.type === 'conflicts') { push('Activity','Class','Subject','Remaining Periods','Reason'); model.unscheduled.forEach(r=>push(r.activity,r.class,r.subject,r.remainingPeriods,r.reason)); }
  return Buffer.from('\ufeff' + rows.join('\n'), 'utf8');
}

export function renderReportHtml(model) {
  const tableHtml = (table) => `<h2>${esc(table.title)}</h2><table><thead><tr>${table.columns.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row => row.kind==='break' ? `<tr class="break"><td>${esc(row.time)}</td><td colspan="${table.columns.length-1}">${esc(row.label)}</td></tr>` : `<tr><th>${esc(row.label)}<div class="time">${esc(row.time)}</div></th>${row.cells.map(c=>`<td style="background:${c.isEmpty?'#fff':esc(c.color||'#ECFDF5')}">${c.isEmpty?'':`<div class="main">${esc(c.main||'')}</div><div class="sub">${esc([c.sub,c.room].filter(Boolean).join(' · '))}</div>`}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const simple = (headers, rows) => `<table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${(rows.length?rows:[headers.map((_,i)=>i===0?'No data':'')]).map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  let body = '';
  if (model.type==='school' || model.type==='class') body = model.classTables.map(tableHtml).join('');
  else if (model.type==='teacher') body = model.teacherTables.map(tableHtml).join('');
  else if (model.type==='room') body = model.roomTables.map(tableHtml).join('');
  else if (model.type==='subjects') body = simple(['Subject','Code','Teachers','Classes','Weekly Periods'], model.subjectRows.map(r=>[r.subject,r.code,r.teachers,r.classes,r.weeklyPeriods]));
  else if (model.type==='workload') body = simple(['Teacher','Subjects','Classes','Weekly Periods','Available Slots','Unavailable'], model.workloadRows.map(r=>[r.teacher,r.subjects,r.classes,r.weeklyPeriods,r.availablePeriods,r.unavailable]));
  else if (model.type==='activities') body = simple(['Activity','Subject','Class','Teacher','Room','Day','Start','End','Duration','Status'], model.activityRows.map(r=>[r.activity,r.subject,r.class,r.teacher,r.room,r.day,r.start,r.end,r.duration,r.status]));
  else if (model.type==='conflicts') body = simple(['Activity','Class','Subject','Remaining Periods','Reason'], model.unscheduled.map(r=>[r.activity,r.class,r.subject,r.remainingPeriods,r.reason]));
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(model.title)}</title>
<style>
:root{--ink:#0f172a;--muted:#475569;--line:#cbd5e1;--brand:#0f766e;}*{box-sizing:border-box}body{font-family:Inter,system-ui,Arial,sans-serif;color:var(--ink);margin:24px;background:#f8fafc}.page{max-width:1400px;margin:0 auto;background:#fff;padding:24px;border:1px solid #e2e8f0;border-radius:12px}h1,h2{margin:0 0 8px}h1{font-size:24px;text-align:center}h2{font-size:16px;margin-top:20px;color:#065f46}.meta{text-align:center;color:var(--muted);margin-bottom:16px;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:10px;font-size:12px}th,td{border:1px solid var(--line);padding:6px;vertical-align:top}thead th{background:var(--brand);color:#fff}.time{font-size:11px;color:var(--muted);margin-top:4px}.sub{font-size:11px;color:var(--muted);margin-top:4px}.main{font-weight:600}.break td,.break th{background:#f1f5f9;font-weight:700;text-align:center}.footer{margin-top:20px;padding-top:10px;border-top:1px solid var(--line);display:flex;justify-content:space-between;color:var(--muted);font-size:12px}@media print{body{background:#fff;margin:0}.page{border:none;border-radius:0;max-width:none;padding:10mm}h2{break-before:page}h2:first-of-type{break-before:auto}}
</style></head><body><div class="page"><h1>${esc(model.title)}</h1><div class="meta">${esc([model.entityLabel, model.meta.academicPeriod && `Academic Period: ${model.meta.academicPeriod}`, model.meta.name, model.meta.source==='published' ? `Published v${model.meta.version??'-'}` : `Draft v${model.meta.version??'-'}`, `Generated ${model.meta.generatedDate}`].filter(Boolean).join(' • '))}</div>${body}<div class="footer"><span>${esc(FOOTER)}</span><span>${esc(model.meta.generatedDate)}</span></div></div></body></html>`;
}

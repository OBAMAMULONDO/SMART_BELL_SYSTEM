import { store } from './store.js';
import { buildWorkspace, createTimetableVersioned, loadTimetableVersioned, updateDraftVersioned, publishVersioned, record } from './versioningService.js';
import { calculateProgress, validateWorkspace } from './schedulingEngine.js';
import { calculateTimes, uid } from './timetableEngine.js';
import { generateBellEvents } from './bellService.js';

const jobs = new Map(); // key: tenantId -> job

function jobKey(tenantId) { return String(tenantId); }
function now() { return new Date().toISOString(); }

export function getGenerationJob(tenantId) { return jobs.get(jobKey(tenantId)) || null; }
function getJob(tenantId) { return getGenerationJob(tenantId); }
function setJob(tenantId, job) { jobs.set(jobKey(tenantId), job); return job; }

function clampInt(v, def=0) { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : def; }

async function loadWs(tenantId, timetableId) {
  const tt = timetableId ? await store.getTimetable(tenantId, timetableId) : await store.ensureWorkspace(tenantId);
  if (!tt) return null;
  const workspace = await buildWorkspace(tenantId, tt);
  return { timetable: tt, workspace };
}

function byName(arr, name, keys=['name','fullName','code','title']) {
  const needle = String(name||'').trim().toLowerCase();
  if (!needle) return null;
  return (arr||[]).find(x => keys.some(k => String(x?.[k]||'').trim().toLowerCase() === needle))
    || (arr||[]).find(x => keys.some(k => String(x?.[k]||'').trim().toLowerCase().includes(needle)));
}

function ensureArray(v) { return Array.isArray(v) ? v : (v == null ? [] : [v]); }

function subjectName(ws, id) { return ws.subjects.find(s=>String(s._id)===String(id))?.name || id; }
function teacherName(ws, id) { return ws.teachers.find(t=>String(t._id)===String(id))?.fullName || id; }
function className(ws, id) { return ws.classes.find(c=>String(c.id)===String(id))?.name || id; }
function roomName(ws, id) { return ws.rooms.find(r=>String(r.id)===String(id))?.name || id; }

function slotLabel(ws, dayId, startPeriodId, duration=1) {
  const day = (ws.days||[]).find(d=>d.id===dayId); const periods = (ws.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
  const idx = periods.findIndex(p=>p.id===startPeriodId); const span = periods.slice(Math.max(0,idx), Math.max(0,idx)+Math.max(1,duration));
  return { day: day?.label || dayId, period: span[0]?.name || startPeriodId, startTime: span[0]?.startTime || '', endTime: span[span.length-1]?.endTime || '' };
}

function makePreview(ws) {
  const days = (ws.days||[]).filter(d=>d.enabled!==false).sort((a,b)=>a.dayOfWeek-b.dayOfWeek);
  const periods = (ws.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
  const breaks = (ws.breaks||[]).filter(b=>b.enabled!==false);
  const occs = ws.occurrences||[];
  const cell = (dayId, periodId) => occs.filter(o=>o.dayId===dayId && String(o.startPeriodId)===String(periodId));
  const mapOcc = (o) => ({ id:o.id, activityId:o.activityId, dayId:o.dayId, periodId:o.startPeriodId, duration:o.duration||1, class:className(ws,o.classId), classId:o.classId, subject:subjectName(ws,o.subjectId), subjectId:o.subjectId, teacher:teacherName(ws,o.teacherId), teacherId:o.teacherId, room:roomName(ws,o.roomId), roomId:o.roomId, startTime:o.startTime, endTime:o.endTime });
  return {
    days: days.map(d=>({ id:d.id, label:d.label, dayOfWeek:d.dayOfWeek })),
    periods: periods.map(p=>({ id:p.id, name:p.name, startTime:p.startTime, endTime:p.endTime })),
    breaks: breaks.map(b=>({ id:b.id, title:b.title, afterPeriodId:b.afterPeriodId, startTime:b.startTime, endTime:b.endTime })),
    classes: (ws.classes||[]).filter(c=>c.status!=='inactive').map(c=>({
      id:c.id, name:c.name,
      rows: periods.map(p=>({ periodId:p.id, period:p.name, startTime:p.startTime, endTime:p.endTime, items: days.map(d=>({ dayId:d.id, day:d.label, occurrences: cell(d.id,p.id).filter(o=>o.classId===c.id).map(mapOcc) })) }))
    })),
    teachers: (ws.teachers||[]).filter(t=>t.isActive!==false).map(t=>({
      id:t._id, name:t.fullName,
      rows: periods.map(p=>({ periodId:p.id, period:p.name, startTime:p.startTime, endTime:p.endTime, items: days.map(d=>({ dayId:d.id, day:d.label, occurrences: cell(d.id,p.id).filter(o=>o.teacherId===t._id).map(mapOcc) })) }))
    })),
    unscheduled: [],
  };
}

function canManage(reqUser) { return !!reqUser && (reqUser.role === 'admin' || reqUser.role === 'super_admin' || reqUser.role === 'manager' || reqUser.role === 'scheduler'); }

export function listToolSchemas() {
  return [
    { name:'get_timetable_context', description:'Get school scheduling context (days, periods, breaks, boundaries, current timetable).', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_classes', description:'List classes. Optionally filter by names.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, names:{type:'array', items:{type:'string'}} }, additionalProperties:false } },
    { name:'get_teachers', description:'List teachers and availability.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_subjects', description:'List subjects.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_teacher_qualifications', description:'List teacher-subject qualifications.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_rooms', description:'List rooms.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_period_plan', description:'Get day/period/break plan.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_existing_timetable', description:'Get existing timetable draft/published data and preview.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, includePreview:{type:'boolean'} }, additionalProperties:false } },
    { name:'get_scheduling_requirements', description:'Get weekly subject requirements per class.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, classNames:{type:'array', items:{type:'string'}} }, additionalProperties:false } },
    { name:'get_timetable_conflicts', description:'Validate timetable and return conflicts.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'get_teacher_workloads', description:'Get teacher workload/capacity summary.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'create_timetable_draft', description:'Create a new timetable draft. Does not publish.', inputSchema:{ type:'object', properties:{ name:{type:'string'}, academicPeriod:{type:'string'}, mode:{type:'string'}, startTime:{type:'string'}, endTime:{type:'string'}, periods:{type:'array'}, breaks:{type:'array'}, days:{type:'array'} }, additionalProperties:true } },
    { name:'generate_class_timetable', description:'Generate/schedule activities for one class in a draft using existing constraints. Global conflict checks applied.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, className:{type:'string'}, classId:{type:'string'}, replaceExisting:{type:'boolean'} }, additionalProperties:false } },
    { name:'generate_multiple_class_timetables', description:'Generate timetables for multiple classes together using shared availability (global scheduling).', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, classNames:{type:'array', items:{type:'string'}}, classIds:{type:'array', items:{type:'string'}}, replaceExisting:{type:'boolean'} }, additionalProperties:false } },
    { name:'generate_school_timetable', description:'Generate timetable for all active classes together (global scheduling).', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, replaceExisting:{type:'boolean'} }, additionalProperties:false } },
    { name:'add_timetable_activity', description:'Add/schedule an activity occurrence in draft.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, className:{type:'string'}, classId:{type:'string'}, subjectName:{type:'string'}, subjectId:{type:'string'}, teacherName:{type:'string'}, teacherId:{type:'string'}, roomName:{type:'string'}, roomId:{type:'string'}, day:{type:'string'}, dayId:{type:'string'}, periodName:{type:'string'}, startPeriodId:{type:'string'}, duration:{type:'number'} }, additionalProperties:false } },
    { name:'update_timetable_activity', description:'Update an existing scheduled occurrence in draft.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, occurrenceId:{type:'string'}, day:{type:'string'}, dayId:{type:'string'}, periodName:{type:'string'}, startPeriodId:{type:'string'}, teacherName:{type:'string'}, teacherId:{type:'string'}, roomName:{type:'string'}, roomId:{type:'string'}, duration:{type:'number'} }, additionalProperties:false } },
    { name:'remove_timetable_activity', description:'Remove an occurrence from draft.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, occurrenceId:{type:'string'} }, additionalProperties:false } },
    { name:'validate_timetable', description:'Run full timetable validation.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'resolve_timetable_conflicts', description:'Attempt safe automatic conflict resolution in draft (limited).', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, maxChanges:{type:'number'} }, additionalProperties:false } },
    { name:'preview_timetable', description:'Return structured timetable preview for classes/teachers.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'} }, additionalProperties:false } },
    { name:'save_timetable_draft', description:'Save draft timetable changes.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, workspace:{type:'object'} }, additionalProperties:true } },
    { name:'publish_timetable', description:'Publish a validated draft timetable. HIGH IMPACT: requires explicit confirmation.', inputSchema:{ type:'object', properties:{ timetableId:{type:'string'}, confirm:{type:'boolean'}, expectedVersion:{type:'number'} }, additionalProperties:false } },
    { name:'get_timetable_generation_status', description:'Get current/last generation job status.', inputSchema:{ type:'object', properties:{}, additionalProperties:false } },
  ];
}

function teacherQualified(ws, teacherId, subjectId) {
  return (ws.qualifications||[]).some(q => q.status==='active' && String(q.teacherId)===String(teacherId) && String(q.subjectId)===String(subjectId));
}
function teacherAllows(ws, teacher, dayId, startPeriodId) {
  const av = (teacher.availability||[]).find(a=>a.dayId===dayId);
  if (av && Array.isArray(av.periodIds) && av.periodIds.length) return av.periodIds.includes(startPeriodId);
  return true;
}

function hasConflict(ws, occ, ignoreId=null) {
  const periods = (ws.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
  const idx = periods.findIndex(p=>p.id===occ.startPeriodId);
  if (idx < 0) return 'Invalid period';
  const span = periods.slice(idx, idx + Math.max(1, occ.duration||1));
  if (span.length !== Math.max(1, occ.duration||1)) return 'Duration does not fit available periods';
  for (const p of span) {
    const pIndex = periods.findIndex(x=>x.id===p.id);
    // break conflict
    for (const b of (ws.breaks||[])) {
      const afterIdx = periods.findIndex(x=>x.id===b.afterPeriodId);
      if (afterIdx === pIndex) {
        // break occupies boundary after period; but lesson uses period slot itself. treat break as non-teaching only when break is represented as slot? our model uses afterPeriodId.
      }
    }
  }
  for (const other of (ws.occurrences||[])) {
    if (ignoreId && String(other.id)===String(ignoreId)) continue;
    if (String(other.dayId)!==String(occ.dayId)) continue;
    const oIdx = periods.findIndex(p=>p.id===other.startPeriodId);
    const oSpan = periods.slice(Math.max(0,oIdx), Math.max(0,oIdx)+Math.max(1,other.duration||1)).map(p=>p.id);
    const nSpan = span.map(p=>p.id);
    const overlap = nSpan.some(id=>oSpan.includes(id));
    if (!overlap) continue;
    if (String(other.classId)===String(occ.classId)) return 'Class conflict';
    if (occ.teacherId && String(other.teacherId)===String(occ.teacherId)) return 'Teacher conflict';
    if (occ.roomId && other.roomId && String(other.roomId)===String(occ.roomId)) return 'Room conflict';
  }
  // teacher availability
  if (occ.teacherId) {
    const teacher = (ws.teachers||[]).find(t=>String(t._id)===String(occ.teacherId));
    if (teacher) for (const p of span) { if (!teacherAllows(ws, teacher, occ.dayId, p.id)) return 'Teacher unavailable'; }
  }
  // qualification
  if (occ.teacherId && occ.subjectId && !teacherQualified(ws, occ.teacherId, occ.subjectId)) return 'Teacher not qualified';
  return null;
}

function pickTeacher(ws, subjectId, dayId, startPeriodId, duration) {
  const active = (ws.teachers||[]).filter(t=>t.isActive!==false);
  const qualified = active.filter(t=>teacherQualified(ws,t._id,subjectId));
  const pool = qualified.length ? qualified : [];
  // rank by current load then name
  const load = (tid) => (ws.occurrences||[]).filter(o=>String(o.teacherId)===String(tid)).length;
  const sorted = pool.slice().sort((a,b)=>load(a._id)-load(b._id) || String(a.fullName).localeCompare(String(b.fullName)));
  for (const t of sorted) {
    const occ = { dayId, startPeriodId, duration, teacherId:t._id, subjectId, classId:'__probe__' };
    // check only teacher-specific constraints
    let ok = true;
    const periods = (ws.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
    const idx = periods.findIndex(p=>p.id===startPeriodId); const span = periods.slice(idx, idx+duration);
    if (span.length!==duration) continue;
    for (const p of span) if (!teacherAllows(ws,t,dayId,p.id)) { ok=false; break; }
    if (!ok) continue;
    const overlap = (ws.occurrences||[]).some(o=>String(o.dayId)===String(dayId) && String(o.teacherId)===String(t._id) && span.some(sp=> {
      const oIdx=periods.findIndex(pp=>pp.id===o.startPeriodId); const oSpan=periods.slice(Math.max(0,oIdx),Math.max(0,oIdx)+Math.max(1,o.duration||1)).map(pp=>pp.id); return oSpan.includes(sp.id);
    }));
    if (!overlap) return t._id;
  }
  return null;
}

function pickRoom(ws, dayId, startPeriodId, duration) {
  const rooms = (ws.rooms||[]).filter(r=>r.isActive!==false);
  const periods = (ws.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
  const idx = periods.findIndex(p=>p.id===startPeriodId); const span = periods.slice(idx, idx+duration).map(p=>p.id);
  for (const r of rooms) {
    const overlap = (ws.occurrences||[]).some(o=>String(o.dayId)===String(dayId) && String(o.roomId)===String(r.id) && (()=>{ const oIdx=periods.findIndex(pp=>pp.id===o.startPeriodId); const oSpan=periods.slice(Math.max(0,oIdx),Math.max(0,oIdx)+Math.max(1,o.duration||1)).map(pp=>pp.id); return span.some(id=>oSpan.includes(id)); })());
    if (!overlap) return r.id;
  }
  return null;
}

function neededOccurrences(ws, classIds) {
  const reqs = (ws.requirements||[]).filter(r=>classIds.includes(String(r.classId)) && r.isRequired!==false);
  const out = [];
  for (const r of reqs) {
    const count = Math.max(0, Math.floor(Number(r.requiredPeriodsPerWeek)||0));
    const existing = (ws.occurrences||[]).filter(o=>String(o.classId)===String(r.classId) && String(o.subjectId)===String(r.subjectId)).length;
    for (let i=existing; i<count; i++) out.push({ classId:String(r.classId), subjectId:String(r.subjectId) });
  }
  // stable order: larger remaining demand first
  out.sort((a,b)=>String(a.classId).localeCompare(String(b.classId)) || String(subjectName(ws,a.subjectId)).localeCompare(String(subjectName(ws,b.subjectId))));
  return out;
}

async function saveWorkspaceDraft(tenantId, timetableId, workspace, actor, summary) {
  const current = await store.getTimetable(tenantId, timetableId);
  if (!current) return { status:404, error:'Timetable not found' };
  const next = { ...workspace, name: workspace.name || current.name };
  const calculated = calculateTimes(next).timetable;
  const validation = validateWorkspace({ ...workspace, ...calculated, subjects:workspace.subjects, teachers:workspace.teachers, qualifications:workspace.qualifications, requirements:workspace.requirements });
  if (validation.blocking.length) return { status:422, error:'Blocking conflicts prevent saving draft', conflicts:validation.conflicts, workspace: { ...workspace, ...calculated } };
  const saved = await store.saveTimetable({ ...current, ...calculated, status: current.status==='published' ? 'published' : 'draft', version: Number(current.version||1)+1 });
  await record(tenantId, actor, 'timetable_edited', 'timetable', saved._id, { version: current.version }, { version: saved.version }, { source:'mcp_ai', ...summary });
  return { status:200, timetable:saved, workspace: await buildWorkspace(tenantId, saved), conflicts:validation.conflicts, progress:validation.progress };
}

export async function generateForClasses(tenantId, { timetableId, classIds, replaceExisting=false }, actor) {
  const loaded = await loadWs(tenantId, timetableId);
  if (!loaded) return { status:404, error:'Timetable not found' };
  const { timetable } = loaded;
  let ws = JSON.parse(JSON.stringify(loaded.workspace));
  const classes = (ws.classes||[]).filter(c=>classIds.includes(String(c.id)));
  if (!classes.length) return { status:400, error:'No matching classes found' };

  const key = jobKey(tenantId);
  const existing = getJob(tenantId);
  if (existing && existing.status === 'running') return { status:409, error:'A timetable generation job is already running', job: existing };
  const job = { id: `job-${Date.now()}`, status:'running', startedAt: now(), finishedAt:null, timetableId:String(timetable._id), classIds:[...classIds], classesTotal:classes.length, classesProcessed:0, activitiesScheduled:0, activitiesRemaining:0, conflicts:[], message:'Generating timetable', cancelRequested:false };
  setJob(tenantId, job);

  if (replaceExisting) {
    ws.occurrences = (ws.occurrences||[]).filter(o=>!classIds.includes(String(o.classId)));
    ws.activities = (ws.activities||[]).filter(a=>!classIds.includes(String(a.classId)));
  }

  const needed = neededOccurrences(ws, classIds);
  job.activitiesRemaining = needed.length;
  const days = (ws.days||[]).filter(d=>d.enabled!==false).sort((a,b)=>a.dayOfWeek-b.dayOfWeek);
  const periods = (ws.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
  const unscheduled = [];

  for (const need of needed) {
    if (job.cancelRequested) { job.status='cancelled'; job.finishedAt=now(); job.message='Generation cancelled'; break; }
    let placed = false;
    for (const day of days) {
      for (const period of periods) {
        const teacherId = pickTeacher(ws, need.subjectId, day.id, period.id, 1);
        if (!teacherId) continue;
        const roomId = pickRoom(ws, day.id, period.id, 1);
        const occ = { id: uid('occ'), classId: need.classId, subjectId: need.subjectId, teacherId, roomId, dayId: day.id, startPeriodId: period.id, duration: 1, startTime: period.startTime, endTime: period.endTime };
        const conflict = hasConflict(ws, occ, null);
        if (conflict) continue;
        ws.occurrences.push(occ);
        // ensure activity exists
        const actId = `act-${need.classId}-${need.subjectId}-${teacherId}`;
        if (!(ws.activities||[]).some(a=>String(a.id)===actId)) ws.activities.push({ id:actId, classId:need.classId, subjectId:need.subjectId, teacherId, roomId, defaultDuration:1, occurrenceIds:[] });
        const act = ws.activities.find(a=>String(a.id)===actId); act.occurrenceIds = Array.from(new Set([...(act.occurrenceIds||[]), occ.id]));
        placed = true;
        job.activitiesScheduled += 1;
        job.activitiesRemaining = Math.max(0, needed.length - job.activitiesScheduled - unscheduled.length);
        break;
      }
      if (placed) break;
    }
    if (!placed) {
      unscheduled.push({ ...need, className: className(ws, need.classId), subjectName: subjectName(ws, need.subjectId), reason: 'No valid teacher/slot found without conflicts (check qualifications, availability, periods, or room capacity).' });
      job.activitiesRemaining = Math.max(0, needed.length - job.activitiesScheduled - unscheduled.length);
    }
    // class progress approximation
    job.classesProcessed = classes.filter(c => !needed.some(n=>n.classId===c.id) || true).length ? Math.min(classes.length, Math.max(job.classesProcessed, classes.findIndex(c=>c.id===need.classId)+1)) : job.classesProcessed;
  }

  const validation = validateWorkspace(ws);
  job.conflicts = validation.conflicts;
  if (job.status === 'running') { job.status = unscheduled.length ? 'completed_with_issues' : 'completed'; job.finishedAt = now(); job.message = unscheduled.length ? `Generated with ${unscheduled.length} unscheduled activities` : 'Generation completed'; }
  job.unscheduled = unscheduled;
  job.progress = validation.progress;
  setJob(tenantId, job);

  const saved = await saveWorkspaceDraft(tenantId, timetable._id, ws, actor, { action:'generate_timetables', classIds, unscheduledCount: unscheduled.length, scheduled: job.activitiesScheduled });
  return { status: saved.status || 200, job, unscheduled, ...saved };
}

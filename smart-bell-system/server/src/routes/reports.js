import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { buildReportModel, renderReportCsv, renderReportHtml, renderReportPdf, renderReportXlsx, resolveReportWorkspace } from '../services/reportService.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

function safeName(value='report') {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'report';
}

function pickParams(req) {
  const src = { ...(req.query || {}), ...(req.body || {}) };
  return {
    type: String(src.type || 'school'),
    timetableId: src.timetableId ? String(src.timetableId) : undefined,
    versionId: src.versionId ? String(src.versionId) : undefined,
    version: src.version != null && src.version !== '' ? Number(src.version) : undefined,
    source: src.source === 'draft' ? 'draft' : 'published',
    classId: src.classId ? String(src.classId) : undefined,
    teacherId: src.teacherId ? String(src.teacherId) : undefined,
    roomId: src.roomId ? String(src.roomId) : undefined,
    orientation: src.orientation === 'portrait' ? 'portrait' : 'landscape',
    pageSize: src.pageSize || 'A4',
    showTeacherNames: src.showTeacherNames,
    showRoomNames: src.showRoomNames,
    showSubjectCodes: src.showSubjectCodes,
    showPeriodNumbers: src.showPeriodNumbers,
    showBreaks: src.showBreaks,
    color: src.color,
    format: String(src.format || 'pdf'),
  };
}

async function build(req) {
  const params = pickParams(req);
  const resolved = await resolveReportWorkspace(req.user.tenantId, params);
  if (resolved.error) return { error: resolved.error, status: resolved.status || 400 };
  const model = buildReportModel(resolved.workspace, resolved.meta, params);
  return { model, params };
}

reportsRouter.get('/reports/model', async (req, res) => {
  const built = await build(req);
  if (built.error) return res.status(built.status).json({ error: built.error });
  res.json({ model: built.model });
});

reportsRouter.get('/reports/export', async (req, res) => {
  const built = await build(req);
  if (built.error) return res.status(built.status).json({ error: built.error });
  const { model, params } = built;
  const base = `${safeName(model.title)}-${safeName(model.entityLabel)}-${safeName(model.meta.name || 'timetable')}`;
  const format = String(params.format || 'pdf').toLowerCase();

  if (format === 'pdf') {
    const buf = await renderReportPdf(model);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`);
    return res.send(buf);
  }
  if (format === 'xlsx') {
    const buf = await renderReportXlsx(model);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
    return res.send(buf);
  }
  if (format === 'csv') {
    const buf = renderReportCsv(model);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
    return res.send(buf);
  }
  if (format === 'html' || format === 'print') {
    const html = renderReportHtml(model);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (format === 'html') res.setHeader('Content-Disposition', `attachment; filename="${base}.html"`);
    return res.send(html);
  }
  return res.status(400).json({ error: 'Unsupported export format' });
});

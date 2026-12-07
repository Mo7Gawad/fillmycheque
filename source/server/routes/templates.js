/*
 * fillmycheque - the user's templates and photos (/api/templates/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { invalidInput } from '../http/guards.js';
import { HttpError, reply } from '../http/respond.js';
import * as activity from '../repo/activity.js';
import * as audit from '../repo/audit.js';
import * as photos from '../repo/photos.js';
import * as templates from '../repo/templates.js';
import { validFields, validNudge, validTemplateName } from '../validate.js';

function notFound() {
  return new HttpError(404, 'not_found');
}

function positions(body) {
  const fields = validFields(body.fields);
  if (!fields) invalidInput('fields');
  const nudge = validNudge(body.nudge);
  if (!nudge) invalidInput('nudge');
  return { fields, nudge };
}

function requiredName(value) {
  const name = validTemplateName(value);
  if (!name) invalidInput('name');
  return name;
}

async function listTemplates(ctx) {
  const { index } = await templates.getIndex(ctx, ctx.auth.user.id);
  return { items: index.items };
}

async function createTemplate(ctx) {
  const name = requiredName(ctx.body.name);
  const { fields, nudge } = positions(ctx.body);
  const template = await templates.createTemplate(ctx, ctx.auth.user.id, { name, fields, nudge, origin: null, updatedBy: 'user' });
  return reply(201, { template: templates.publicTemplate(template) });
}

async function getTemplate(ctx) {
  const found = await templates.getTemplate(ctx, ctx.auth.user.id, ctx.params.id);
  if (!found) throw notFound();
  return { template: templates.publicTemplate(found.template) };
}

async function saveTemplate(ctx) {
  const { baseRev } = ctx.body;
  if (!Number.isInteger(baseRev) || baseRev < 1) invalidInput('baseRev');
  const name = ctx.body.name === undefined ? undefined : requiredName(ctx.body.name);
  const { fields, nudge } = positions(ctx.body);
  const saved = await templates.saveTemplate(ctx, ctx.auth.user.id, ctx.params.id, {
    baseRev, name, fields, nudge, updatedBy: 'user'
  });
  if (!saved) throw notFound();
  return { template: templates.publicTemplate(saved) };
}

async function deleteTemplate(ctx) {
  if (!(await templates.deleteTemplate(ctx, ctx.auth.user.id, ctx.params.id))) throw notFound();
  return { ok: true };
}

async function revertTemplate(ctx) {
  const userId = ctx.auth.user.id;
  const templateId = ctx.params.id;
  const { baseRev } = ctx.body;
  if (baseRev !== undefined && (!Number.isInteger(baseRev) || baseRev < 1)) invalidInput('baseRev');
  const out = await templates.revert(ctx, userId, templateId, { baseRev });
  if (!out) throw new HttpError(404, 'nothing_to_revert');
  const detail = templates.describeChanges(out.replaced, out.template) || 'No position changes';
  // The revert is done; the records below must not turn it into an error.
  try {
    await audit.append(ctx, {
      action: 'user.reverted_admin_change', actor: 'user', userId, userEmail: null,
      templateId, templateName: out.template.name, detail
    });
  } catch (err) {
    ctx.log.warn('audit_failed', { uid: userId, tid: templateId, error: err && err.name ? err.name : 'Error' });
  }
  try {
    await activity.append(ctx, userId, {
      action: 'user.reverted_admin_change', templateId, templateName: out.template.name,
      note: null, detail, revertable: false
    }, { settleTemplate: templateId });
  } catch (err) {
    ctx.log.warn('activity_failed', { uid: userId, tid: templateId, error: err && err.name ? err.name : 'Error' });
  }
  return { template: templates.publicTemplate(out.template) };
}

async function ackTemplate(ctx) {
  if (!(await templates.ack(ctx, ctx.auth.user.id, ctx.params.id))) throw notFound();
  return { ok: true };
}

async function getPhoto(ctx) {
  const photo = await photos.get(ctx, ctx.auth.user.id, ctx.params.id);
  if (!photo) throw notFound();
  return photo;
}

async function putPhoto(ctx) {
  const out = await photos.put(ctx, ctx.auth.user.id, ctx.params.id, ctx.body.data, 'user');
  if (!out) throw notFound();
  return { ok: true, bytes: out.bytes };
}

async function deletePhoto(ctx) {
  if (!(await photos.remove(ctx, ctx.auth.user.id, ctx.params.id))) throw notFound();
  return { ok: true };
}

/**
 * Registers the template and photo routes (SPEC 9.4). Every route needs a
 * user session and works only inside that user's own folder, so an id of
 * someone else's template answers 404. Writes are limited per account
 * (429 rate_limited) and by the content share of the monthly write budget
 * (503 service_paused). Bodies never accept cheque content:
 * unknown fields are refused.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  const USER = { auth: 'user' };
  // Every route that writes is limited per account and stops before the
  // monthly write budget is spent, so sign-in always keeps some of it.
  const WRITE = { ...USER, userRateGroup: 'writes', writeBudget: 'content' };
  const READ = { ...USER, userRateGroup: 'reads' };
  router.add('GET', '/templates', listTemplates, READ);
  router.add('POST', '/templates', createTemplate, { ...WRITE, fields: ['name', 'fields', 'nudge'] });
  router.add('GET', '/templates/:id', getTemplate, READ);
  router.add('PUT', '/templates/:id', saveTemplate, { ...WRITE, fields: ['baseRev', 'name', 'fields', 'nudge'] });
  router.add('DELETE', '/templates/:id', deleteTemplate, WRITE);
  router.add('POST', '/templates/:id/revert', revertTemplate, { ...WRITE, fields: ['baseRev'] });
  router.add('POST', '/templates/:id/ack', ackTemplate, { ...WRITE, fields: [] });
  router.add('GET', '/templates/:id/photo', getPhoto, READ);
  router.add('PUT', '/templates/:id/photo', putPhoto, { ...WRITE, fields: ['data'], bodyLimit: LIMITS.photoBodyLimit });
  router.add('DELETE', '/templates/:id/photo', deletePhoto, WRITE);
}

/*
 * fillmycheque - the user's templates and photos (/api/templates/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { invalidInput, requireLayout } from '../http/guards.js';
import { HttpError, reply } from '../http/respond.js';
import * as activity from '../repo/activity.js';
import * as audit from '../repo/audit.js';
import * as photos from '../repo/photos.js';
import * as templates from '../repo/templates.js';
import { validCheque, validFields, validNudge, validReady, validTemplateName } from '../validate.js';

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

// Optional cheque (absent gives undefined) and ready flag of a body.
function chequeAndReady(body) {
  let cheque;
  if (body.cheque !== undefined) {
    cheque = validCheque(body.cheque);
    if (!cheque) invalidInput('cheque');
  }
  const ready = validReady(body.ready);
  if (ready === null) invalidInput('ready');
  return { cheque, ready };
}

function requiredName(value) {
  const name = validTemplateName(value);
  if (!name) invalidInput('name');
  return name;
}

// Handlers work in the folder of `ctx.auth.owner`: the signed-in user, or
// the admin's own workspace. `opts` is passed to the repository (the
// workspace has no directory entry to keep in step).
function handlers(opts) {
  return {
    async list(ctx) {
      const { index } = await templates.getIndex(ctx, ctx.auth.owner);
      return { items: index.items };
    },

    async create(ctx) {
      requireLayout(ctx);
      const name = requiredName(ctx.body.name);
      const { fields, nudge } = positions(ctx.body);
      const { cheque, ready } = chequeAndReady(ctx.body);
      const template = await templates.createTemplate(ctx, ctx.auth.owner,
        { name, fields, nudge, cheque, ready: ready === true, origin: null, updatedBy: 'user' }, opts);
      return reply(201, { template: templates.publicTemplate(template) });
    },

    async get(ctx) {
      requireLayout(ctx);
      const found = await templates.getTemplate(ctx, ctx.auth.owner, ctx.params.id);
      if (!found) throw notFound();
      return { template: templates.publicTemplate(found.template) };
    },

    async save(ctx) {
      requireLayout(ctx);
      const { baseRev } = ctx.body;
      if (!Number.isInteger(baseRev) || baseRev < 1) invalidInput('baseRev');
      const name = ctx.body.name === undefined ? undefined : requiredName(ctx.body.name);
      const { fields, nudge } = positions(ctx.body);
      const { cheque, ready } = chequeAndReady(ctx.body);
      const saved = await templates.saveTemplate(ctx, ctx.auth.owner, ctx.params.id, {
        baseRev, name, fields, nudge, cheque, ready: ready === true ? true : undefined, updatedBy: 'user'
      });
      if (!saved) throw notFound();
      return { template: templates.publicTemplate(saved) };
    },

    // "Yes, it's ready" after a test print: one write of the template file,
    // none when it is already ready.
    async ready(ctx) {
      requireLayout(ctx);
      if ((await templates.markReady(ctx, ctx.auth.owner, ctx.params.id)) === false) throw notFound();
      return { ok: true };
    },

    async remove(ctx) {
      if (!(await templates.deleteTemplate(ctx, ctx.auth.owner, ctx.params.id, opts))) throw notFound();
      return { ok: true };
    },

    async getPhoto(ctx) {
      const photo = await photos.get(ctx, ctx.auth.owner, ctx.params.id);
      if (!photo) throw notFound();
      return photo;
    },

    async putPhoto(ctx) {
      const out = await photos.put(ctx, ctx.auth.owner, ctx.params.id, ctx.body.data, 'user');
      if (!out) throw notFound();
      return { ok: true, bytes: out.bytes };
    },

    async removePhoto(ctx) {
      if (!(await photos.remove(ctx, ctx.auth.owner, ctx.params.id))) throw notFound();
      return { ok: true };
    }
  };
}

async function revertTemplate(ctx) {
  requireLayout(ctx);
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

/**
 * Registers one set of template and photo routes under `prefix`, guarded by
 * `auth`. Every route works only inside the owner's own folder
 * (`ctx.auth.owner`), so an id of someone else's template answers 404.
 * Writes are limited per account (429 rate_limited) and by the content
 * share of the monthly write budget (503 service_paused). Bodies never
 * accept cheque content (date, beneficiary, amount; `cheque` is only the
 * cheque's bank, size and placement): unknown fields are refused. Routes
 * that read or write positions need the current page layout (X-Layout: 2,
 * else 409 reload_required); the list and photo routes do not.
 *
 * With `workspace: true` (the admin's own workspace) the directory's
 * template count is not touched, and there is no revert or ack: workspace
 * templates never carry an admin origin tag.
 * @param {{ add: Function }} router
 * @param {{ prefix: string, auth: string, workspace?: boolean }} options
 */
export function registerTemplateRoutes(router, { prefix, auth, workspace = false }) {
  const h = handlers(workspace ? { directory: false } : {});
  // Every route that writes is limited per account and stops before the
  // monthly write budget is spent, so sign-in always keeps some of it.
  const WRITE = { auth, userRateGroup: 'writes', writeBudget: 'content' };
  const READ = { auth, userRateGroup: 'reads' };
  router.add('GET', prefix, h.list, READ);
  router.add('POST', prefix, h.create, { ...WRITE, fields: ['name', 'fields', 'nudge', 'cheque', 'ready'] });
  router.add('GET', prefix + '/:id', h.get, READ);
  router.add('PUT', prefix + '/:id', h.save, { ...WRITE, fields: ['baseRev', 'name', 'fields', 'nudge', 'cheque', 'ready'] });
  router.add('POST', prefix + '/:id/ready', h.ready, { ...WRITE, fields: [] });
  router.add('DELETE', prefix + '/:id', h.remove, WRITE);
  if (!workspace) {
    router.add('POST', prefix + '/:id/revert', revertTemplate, { ...WRITE, fields: ['baseRev'] });
    router.add('POST', prefix + '/:id/ack', ackTemplate, { ...WRITE, fields: [] });
  }
  router.add('GET', prefix + '/:id/photo', h.getPhoto, READ);
  router.add('PUT', prefix + '/:id/photo', h.putPhoto, { ...WRITE, fields: ['data'], bodyLimit: LIMITS.photoBodyLimit });
  router.add('DELETE', prefix + '/:id/photo', h.removePhoto, WRITE);
}

/**
 * Registers the user's template and photo routes (SPEC 9.4) under
 * /templates with the user guard.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  registerTemplateRoutes(router, { prefix: '/templates', auth: 'user' });
}

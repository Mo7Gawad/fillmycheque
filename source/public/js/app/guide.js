/*
 * fillmycheque - the Printing guide page (Help): the setup steps with pictures, to follow on a phone at the printer
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, replaceChildren } from '../lib/dom.js';
import { STANDARD_CHEQUE } from '../shared/cheque-geometry.js';
import { settingsList } from './print-help.js';
import { a4Art, chequeArt, printSettingsArt, testPageArt } from './setup-art.js';
import { PLACE_ORDER } from './setup.js';

function section(titleKey, ...body) {
  return h('section', { class: 'print-guide__step' }, h('h2', { class: 'print-guide__title', i18n: titleKey }), ...body);
}

/**
 * Renders the Printing guide. Read only: no form and no writes. The
 * pictures use the open template's cheque (the standard cheque when none).
 * @param {{ root: HTMLElement, focus: boolean, cheque?: { w: number, h: number, place: string } }} opts
 */
export function showGuide(opts) {
  const cheque = opts.cheque || STANDARD_CHEQUE;
  const places = h('div', { class: 'print-guide__places', dir: 'ltr' }, PLACE_ORDER.map((place) =>
    h('figure', { class: 'print-guide__place' + (place === cheque.place ? ' is-on' : '') },
      a4Art({ cheque, place, size: 'sm' }),
      h('figcaption', { dir: 'auto' }, h('span', { i18n: 'app.place.' + place }),
        place === cheque.place ? h('b', { class: 'print-guide__yours', i18n: 'app.place.yours' }) : null))));
  const card = h('div', { class: 'card print-guide' },
    h('h1', { id: 'guide-title', tabindex: '-1', i18n: 'app.guide.title' }),
    h('p', { class: 'muted', i18n: 'app.guide.intro' }),
    section('app.guide.s1.title', h('p', { i18n: 'app.guide.s1.text' }), chequeArt({ cheque, focus: 'size' })),
    section('app.guide.s2.title', h('p', { i18n: 'app.guide.s2.text' }), places),
    section('app.guide.s3.title', h('p', { i18n: 'app.guide.s3.text' }), testPageArt(),
      h('p', { class: 'muted small', i18n: 'app.test.scaled' })),
    section('app.guide.s4.title', printSettingsArt(), settingsList(), h('p', { class: 'muted small', i18n: 'app.printHelp.note' })),
    section('app.guide.s5.title', h('p', { i18n: 'app.how.step4' })),
    h('p', { class: 'list-back' }, h('a', { href: '#main' },
      h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.guide.back' }))));
  replaceChildren(opts.root, card);
  if (opts.focus) card.querySelector('#guide-title').focus();
}

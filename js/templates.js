/* Starter labels for a 30 mm label (240 x 96 dots). Functions, so that the texts follow the language. */
(() => {
  'use strict';
  const T = (text, x, y, w, h, o = {}) => ({type: 'text', text, x, y, w, h, ...o});
  const light = {bold: false};
  window.TEMPLATES = {
    // Shown on the first visit: one of each common element, ready to be clicked and changed.
    tpl_welcome: () => ({els: [
      {type: 'shape', kind: 'rect', x: 10, y: 2, w: 220, h: 92, radius: 10, stroke: 3},
      {type: 'icon', name: 'heart', x: 18, y: 12, w: 30, h: 30, weight: 2.5},
      T(t('ex_welcome'), 52, 9, 102, 36, {align: 'left'}),
      {type: 'shape', kind: 'line', x: 18, y: 49, w: 136, h: 6, stroke: 2},
      T(t('ex_welcome_note'), 18, 60, 136, 22, {...light, align: 'left'}),
      {type: 'qr', data: 'Welcome', x: 156, y: 14, w: 68, h: 68}]}),
    tpl_name: () => ({els: [T(t('ex_name'), 12, 10, 216, 76)]}),
    tpl_two: () => ({els: [
      T(t('ex_title'), 10, 8, 220, 46),
      {type: 'shape', kind: 'line', x: 10, y: 56, w: 220, h: 6, stroke: 2},
      T(t('ex_note'), 10, 65, 220, 25, light)]}),
    tpl_asset: () => ({
      els: [
        {type: 'qr', data: 'INV-{{n:0000}}', x: 8, y: 6, w: 84, h: 84},
        T(t('ex_item'), 102, 10, 130, 24, {...light, align: 'left'}),
        T('{{n:0000}}', 102, 38, 130, 48, {align: 'left'})],
      series: {mode: 'count', start: 1, step: 1, count: 10},
    }),
    tpl_wifi: () => ({els: [
      {type: 'qr', kind: 'wifi', ssid: 'MyNetwork', pass: 'password', x: 10, y: 6, w: 84, h: 84},
      {type: 'icon', name: 'wifi', x: 142, y: 6, w: 46, h: 46, weight: 2.5},
      T('MyNetwork', 102, 58, 130, 28)]}),
    tpl_food: () => ({els: [
      {type: 'icon', name: 'snow', x: 10, y: 21, w: 54, h: 54},
      T(t('ex_soup'), 74, 8, 158, 48, {align: 'left'}),
      T('{{date:DD.MM.YY}} → {{date+90:DD.MM.YY}}', 74, 64, 158, 22, {...light, align: 'left'})]}),
    tpl_form: () => ({
      els: [T(`{{${t('ex_food')}}}`, 8, 4, 224, 44), {type: 'shape', kind: 'line', x: 8, y: 49, w: 224, h: 6, stroke: 2},
        T(`${t('ex_cooked')}: {{${t('ex_cooked')}:DD.MM.YYYY}}`, 8, 56, 224, 17, {...light, align: 'left'}),
        T(`${t('ex_use_by')}: {{${t('ex_cooked')}+90:DD.MM.YYYY}}`, 8, 76, 224, 17, {align: 'left'})],
      series: {mode: 'form', form: [{key: t('ex_food'), type: 'text', value: t('ex_soup')}, {key: t('ex_cooked'), type: 'date', value: new Date().toLocaleDateString('sv')}]},
    }),
    tpl_price: () => ({els: [T('2,49 €', 10, 6, 220, 58), T(t('ex_tea'), 10, 68, 220, 24, light)]}),
    tpl_cable: () => ({els: [
      T(t('ex_router'), 10, 22, 100, 52),
      {type: 'shape', kind: 'line', x: 75, y: 45, w: 90, h: 6, rot: 90, stroke: 2, dash: true},
      T(t('ex_router'), 130, 22, 100, 52, {rot: 180})]}),
    tpl_wrap: () => ({
      els: [0, 1, 2, 3].map(i => T('NET-{{n:00}}', 8 + i * 58 - 22, 34, 94, 28, {rot: 90})),
      series: {mode: 'count', start: 1, step: 1, count: 12},
    }),
    tpl_fragile: () => ({els: [
      {type: 'icon', name: 'fragile', x: 8, y: 14, w: 68, h: 68},
      T(t('ex_fragile'), 76, 16, 88, 64),
      {type: 'icon', name: 'up', x: 162, y: 14, w: 68, h: 68}]}),
    tpl_code: () => ({els: [
      T(t('ex_tea'), 10, 5, 220, 22),
      {type: 'barcode', format: 'ean13', data: '400638133393', x: 10, y: 30, w: 220, h: 62}]}),
    tpl_warn: () => ({els: [
      {type: 'shape', kind: 'rect', x: 10, y: 4, w: 220, h: 88, radius: 10, stroke: 4},
      {type: 'icon', name: 'warning', x: 16, y: 16, w: 64, h: 64, weight: 2.2},
      T(t('ex_warn'), 88, 15, 138, 66)]}),
    tpl_address: () => ({els: [
      {type: 'icon', name: 'home', x: 10, y: 26, w: 40, h: 40},
      T(t('ex_address'), 58, 6, 172, 84, {...light, align: 'left'})]}),
    tpl_found: () => ({els: [
      {type: 'icon', name: 'phone', x: 10, y: 22, w: 50, h: 50},
      T(t('ex_found'), 64, 8, 166, 36, {align: 'left'}),
      T('+421 900 123 456', 64, 52, 166, 32, {...light, align: 'left'})]}),
    tpl_spice: () => ({els: [
      {type: 'shape', kind: 'rect', x: 10, y: 3, w: 220, h: 90, radius: 40, stroke: 3},
      T(t('ex_spice'), 30, 10, 180, 52),
      T('{{date:MM/YYYY}}', 30, 64, 180, 22, light)]}),
    tpl_medicine: () => ({els: [
      {type: 'icon', name: 'pill', x: 10, y: 20, w: 56, h: 56},
      T(t('ex_medicine'), 74, 8, 156, 46, {align: 'left'}),
      T(`${t('ex_expires')} {{date+365:MM/YYYY}}`, 74, 60, 156, 24, {...light, align: 'left'})]}),
    tpl_plant: () => ({els: [
      {type: 'icon', name: 'leaf', x: 10, y: 18, w: 60, h: 60},
      T(t('ex_plant'), 76, 8, 154, 48, {align: 'left'}),
      T(`${t('ex_sown')} {{date:DD.MM.YYYY}}`, 76, 62, 154, 22, {...light, align: 'left'})]}),
    tpl_sale: () => ({els: [
      T('-20 %', 10, 4, 150, 60),
      T(t('ex_sale'), 10, 66, 150, 26, light),
      {type: 'icon', name: 'tag', x: 166, y: 18, w: 60, h: 60}]}),
    tpl_scan: () => ({els: [
      {type: 'qr', data: 'https://example.com', x: 10, y: 6, w: 84, h: 84},
      T(t('ex_scan_me'), 102, 8, 128, 50, {align: 'left'}),
      T('example.com', 102, 64, 128, 22, {...light, align: 'left'})]}),
    tpl_archive: () => ({els: [
      {type: 'icon', name: 'box', x: 10, y: 18, w: 60, h: 60},
      T(t('ex_archive'), 76, 8, 154, 46, {align: 'left'}),
      T('{{date:YYYY}}', 76, 58, 154, 30, {...light, align: 'left'})]}),
    tpl_socket: () => ({
      els: [{type: 'icon', name: 'socket', x: 10, y: 18, w: 60, h: 60}, T(`${t('ex_socket')} {{n}}`, 76, 14, 154, 68, {align: 'left'})],
      series: {mode: 'count', start: 1, step: 1, count: 6},
    }),
  };
})();

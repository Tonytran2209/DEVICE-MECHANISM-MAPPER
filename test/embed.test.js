import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {popupArea} from '../public/embed.js';

test('embedded popups open in the part of the tall frame the visitor can see', () => {
 assert.deepEqual(popupArea({top:2061,height:900},2963),{top:2061,height:900});
 assert.deepEqual(popupArea({top:0,height:200},2963),{top:0,height:640});
 assert.deepEqual(popupArea({top:2863,height:100},2963),{top:2323,height:640});
 assert.deepEqual(popupArea({top:-50,height:640},500),{top:0,height:500});
});

test('the embedded popup backdrop is the page colour, so the frame edge does not show', () => {
 const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
 const paper=css.match(/--paper:(#[0-9A-F]{6})/)[1];
 assert.ok(css.includes(`.mapper-embed dialog::backdrop{background:${paper}`));
});

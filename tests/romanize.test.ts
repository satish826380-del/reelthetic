import assert from 'node:assert/strict';
import { test } from 'node:test';
import { romanize } from '../src/lib/romanize.ts';

test('Hindi and Punjabi script read as Hinglish', () => {
  const said = 'अखियाँ दे सामने तू बैठा रवे देर तक, वे गुलाब मैं जनाब, कैंदा तोड़े ਤੇਰੇ ਨਾਲ ਪਿਆਰ ਕਮਰਾ';
  assert.equal(romanize(said), 'akhiyaan de saamne tu baitha rave der tak, ve gulaab main janaab, kainda tode tere naal piaar kamra');
  assert.equal(romanize('try it best now.'), 'try it best now.');
});

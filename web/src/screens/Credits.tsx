import { PageHeader } from '@freeappstore/sdk/ui';
import { SCANS } from '../scans';
import { Page } from '../ui';

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
const CODE = [
  ['FreeSewing', 'https://freesewing.eu', 'Copyright (c) 2022 Joost De Cock', 'The sewing patterns and the way they fit body measurements.'],
  ['Bezier.js', 'https://pomax.github.io/bezierjs', 'Copyright (c) 2023 Pomax', 'Curves in the patterns.'],
  ['Lodash', 'https://lodash.com', 'Copyright jQuery Foundation and other contributors', 'Based on Underscore.js, copyright Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors.'],
  ['hooks', 'https://github.com/bnoguchi/hooks-js', 'Brian Noguchi', 'Used inside the pattern library.'],
] as const;
const H = 'mt-8 mb-2 text-lg font-semibold';

export default function Credits() {
  return (
    <Page>
      <PageHeader title="Libraries and credits" />
      <div className="max-w-2xl text-base leading-relaxed">
        <h2 className={H}>Sewing patterns</h2>
        <p className="m-0">Every garment is drafted by FreeSewing, an open library of made-to-measure sewing patterns. Fashion Line picks the closest pattern, sets it to your measurements and lays out the pieces. It is not made or approved by FreeSewing.</p>
        <h2 className={H}>Fabrics</h2>
        <p className="m-0">These fabrics are scans of real cloth from Poly Haven, given to everyone under CC0. The other fabrics are made by Fashion Line.</p>
        <ul className="mt-2 mb-0 pl-5">{Object.values(SCANS).map((s) => <li key={s.name}><a href={s.page} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-ink underline">{s.name}</a> by {s.by}</li>)}</ul>
        <h2 className={H}>Code</h2>
        <ul className="m-0 pl-5">{CODE.map(([n, u, c, what]) => <li key={n} className="mb-2"><a href={u} target="_blank" rel="noopener noreferrer" className="text-ink underline">{n}</a>, {c}. {what}</li>)}</ul>
        <p className="mt-4 mb-1">All four come under the MIT licence:</p>
        <p className="m-0 rounded-lg border border-solid border-line p-3 text-sm whitespace-pre-line text-muted">{MIT}</p>
        <h2 className={H}>Before you sew</h2>
        <p className="m-0">Sew a test garment in cheap cloth first and check it on a body. The pieces and sizes come from a tested library, but your changes to them have not been sewn by anyone yet.</p>
      </div>
    </Page>
  );
}

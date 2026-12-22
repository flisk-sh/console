// The picture the platform is built around: your site on the left, one wire to each service on the right.
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Heading, Text } from '@astryxdesign/core/Text';
import { Spinner } from '@astryxdesign/core/Spinner';
import { countOn, readWires } from './services.js';

const ROW = 64;
const SAY = { on: ['success', 'Connected'], todo: ['warning', 'To do'], ready: ['neutral', 'Ready'], closed: ['neutral', 'Not open yet'], unknown: ['neutral', 'Could not check'], wait: ['neutral', 'Checking'] };

function SiteFacts({ site, repo, result, busy }) {
  if (!site) return <Text type="supporting" color="secondary">{repo ? 'No website yet' : 'Your website goes here'}</Text>;
  if (!result) return <Text type="supporting" color="secondary">{busy ? 'Opening the site…' : 'Not checked yet'}</Text>;
  if (result.state !== 'ok') return <><Badge variant={result.state === 'bad' ? 'error' : 'neutral'} label={result.state === 'bad' ? 'Down' : 'Unknown'} /><Text type="supporting" color="secondary">{result.message}</Text></>;
  return (
    <>
      <Badge variant="success" label="Up" />
      <Text type="supporting" color="secondary" hasTabularNumbers>{`Answered in ${result.ms} ms${result.host ? `, from ${result.host}` : ''}`}</Text>
    </>
  );
}

function Row({ s, onOpen }) {
  const { wire } = s;
  const [variant, word] = SAY[wire.state];
  return (
    <li className={`wire-row is-${wire.state}`}>
      <img src={s.icon} alt="" width="32" height="32" />
      <div className="wire-words">
        <div className="wire-name"><Text weight="semibold">{s.name}</Text><Text type="supporting" color="secondary">{s.product}</Text></div>
        <div aria-live={s.id !== 'ship' ? undefined : wire.state === 'wait' ? 'off' /* the spinner says it */ : 'polite'}><Text type="supporting" color="secondary" maxLines={2}>{wire.text}</Text></div>
      </div>
      <div className="wire-end">
        {wire.state === 'wait' ? <Spinner size="sm" aria-label={`${s.name}: ${wire.text}`} />
          : wire.score !== undefined ? <Badge variant={variant} label={`${Math.round(wire.score)} of 100`} />
            : wire.state === 'ready' ? null : <Badge variant={wire.word ? 'error' : variant} label={wire.word ?? word} />}
        {wire.page && <Button size="sm" label={wire.page.label} aria-label={`${wire.page.label}: ${s.product}`} href={wire.page.href} target="_blank" rel="noopener" />}
        {wire.action && <Button size="sm" variant={s.id === 'ship' && wire.state === 'ready' ? 'primary' : 'secondary'} label={wire.action.label} aria-label={`${wire.action.label}: ${s.product}`}
          {...(wire.action.opens ? { onClick: () => onOpen(wire.action.opens) } : { href: wire.action.href, target: '_blank', rel: 'noopener' })} />}
      </div>
    </li>
  );
}

export function Wires({ site = '', repo = '', results = {}, busy = false, level = 2, ship, onOpen }) {
  const wires = readWires({ site, repo, results, busy, ship });
  const H = wires.length * ROW;
  const on = countOn(wires);
  return (
    <section className="wires" aria-label="What your site is connected to">
      <div className="wire-site">
        <div className={`site-node ${results.site?.state === 'ok' ? 'is-up' : ''}`}>
          <Heading level={level} type={undefined} wordBreak="break-word">{site || repo || 'your-site.com'}</Heading>
          {site && repo && <Text type="supporting" color="secondary" wordBreak="break-word">{repo}</Text>}
          <SiteFacts site={site} repo={repo} result={results.site} busy={busy} />
          {(site || repo) && <div aria-live="polite"><Text type="supporting" color="secondary">{busy ? 'Checking…' : `${on} of ${wires.length} connected${results.start ? `, checked at ${new Date(results.start.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`}</Text></div>}
        </div>
      </div>
      <svg className="wire-lines" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ height: H }}>
        {wires.map((s, i) => {
          const y = i * ROW + ROW / 2;
          const d = `M0 ${H / 2}C55 ${H / 2} 45 ${y} 100 ${y}`;
          return <g key={s.id} className={`is-${s.wire.state}`}><path d={d} />{s.wire.state === 'on' && <path className="pulse" d={d} pathLength="100" />}</g>;
        })}
      </svg>
      <ul className="wire-list">{wires.map((s) => <Row key={s.id} s={s} onOpen={onOpen} />)}</ul>
    </section>
  );
}

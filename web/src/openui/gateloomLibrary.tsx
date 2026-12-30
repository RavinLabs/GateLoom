import { createContext, useContext, useState } from 'react';
import { createLibrary, defineComponent } from '@openuidev/react-lang';
import { z } from 'zod/v4';
import './gateloomOpenUi.css';

export const OpenUiActionContext = createContext<((prompt: string) => void) | undefined>(undefined);

const Tone = z.enum(['neutral', 'info', 'ok', 'warn', 'critical']).optional();
const TextTone = z.enum(['default', 'muted', 'faint', 'neutral', 'info', 'ok', 'warn', 'critical']).optional();
const FlexChildren = z.any().optional();

function toChildrenArray(children: unknown): unknown[] {
  if (Array.isArray(children)) return children;
  if (children === null || children === undefined) return [];
  return [children];
}

function toneClass(tone?: string) {
  if (tone === 'ok') return 'oui-tone-ok';
  if (tone === 'info') return 'oui-tone-info';
  if (tone === 'warn') return 'oui-tone-warn';
  if (tone === 'critical') return 'oui-tone-critical';
  return '';
}

function toneHex(tone?: string) {
  if (tone === 'ok') return '#4ade80';
  if (tone === 'warn') return '#fbbf24';
  if (tone === 'critical') return '#f87171';
  if (tone === 'info') return '#38bdf8';
  return '#94a3b8';
}

const Stack = defineComponent({
  name: 'Stack',
  description: 'Vertical or horizontal flex container holding child components.',
  props: z.object({
    children: FlexChildren,
    direction: z.enum(['vertical', 'horizontal']).optional(),
    gap: z.number().optional(),
  }),
  component: ({ props, renderNode }) => (
    <div
      className={`oui-stack ${props.direction === 'horizontal' ? 'oui-stack-h' : 'oui-stack-v'}`}
      style={{ gap: props.gap ?? 8 }}
    >
      {toChildrenArray(props.children).map((child, i) => (
        <div key={i} style={{ minWidth: 0 }}>{renderNode(child)}</div>
      ))}
    </div>
  ),
});

const Grid = defineComponent({
  name: 'Grid',
  description: 'Responsive grid container (1 to 4 columns).',
  props: z.object({
    children: FlexChildren,
    columns: z.number().optional(),
  }),
  component: ({ props, renderNode }) => {
    const cols = Math.max(1, Math.min(4, Math.round(props.columns ?? 2)));
    return (
      <div className="oui-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {toChildrenArray(props.children).map((child, i) => (
          <div key={i} style={{ minWidth: 0 }}>{renderNode(child)}</div>
        ))}
      </div>
    );
  },
});

const Card = defineComponent({
  name: 'Card',
  description: 'Bordered rounded-square container with optional title, subtitle, children, and tone.',
  props: z.object({
    title: z.string().optional(),
    subtitle: z.string().optional(),
    children: FlexChildren,
    tone: Tone,
  }),
  component: ({ props, renderNode }) => {
    const kids = toChildrenArray(props.children);
    const borderAccent =
      props.tone && props.tone !== 'neutral' ? { borderColor: `${toneHex(props.tone)}55` } : undefined;
    return (
      <div className={`oui-card ${toneClass(props.tone)}`} style={borderAccent}>
        {props.title && <div className="oui-card-title">{props.title}</div>}
        {props.subtitle && <div className="oui-card-sub">{props.subtitle}</div>}
        {kids.length > 0 && (
          <div className="oui-stack oui-stack-v" style={{ gap: 6 }}>
            {kids.map((c, i) => (
              <div key={i}>{renderNode(c)}</div>
            ))}
          </div>
        )}
      </div>
    );
  },
});

const Section = defineComponent({
  name: 'Section',
  description: 'Titled section grouping child elements.',
  props: z.object({
    title: z.string(),
    children: FlexChildren,
  }),
  component: ({ props, renderNode }) => (
    <div className="oui-section">
      <div className="oui-section-head">{props.title}</div>
      {toChildrenArray(props.children).map((c, i) => (
        <div key={i}>{renderNode(c)}</div>
      ))}
    </div>
  ),
});

const Divider = defineComponent({
  name: 'Divider',
  description: 'Subtle horizontal divider line.',
  props: z.object({}),
  component: () => <hr className="oui-hr" />,
});

const Heading = defineComponent({
  name: 'Heading',
  description: 'Section heading (level 1-4).',
  props: z.object({
    text: z.string(),
    level: z.number().optional(),
  }),
  component: ({ props }) => {
    const lv = props.level ?? 2;
    const fontSize = lv === 1 ? 16 : lv === 2 ? 14.5 : lv === 3 ? 13.5 : 12.5;
    return <div className="oui-heading" style={{ fontSize }}>{props.text}</div>;
  },
});

const Text = defineComponent({
  name: 'Text',
  description: 'Body paragraph text with optional tone (default, muted, faint, neutral, info, ok, warn, critical).',
  props: z.object({
    text: z.string(),
    tone: TextTone,
  }),
  component: ({ props }) => {
    const t = props.tone;
    const isSemantic = t === 'ok' || t === 'info' || t === 'warn' || t === 'critical';
    return (
      <p
        className={`oui-text ${t === 'muted' || t === 'neutral' ? 'oui-text-muted' : t === 'faint' ? 'oui-text-faint' : ''}`}
        style={isSemantic ? { color: toneHex(t) } : undefined}
      >
        {props.text}
      </p>
    );
  },
});

const Badge = defineComponent({
  name: 'Badge',
  description: 'Compact colored status badge.',
  props: z.object({ label: z.string(), tone: Tone }),
  component: ({ props }) => <span className={`oui-badge ${toneClass(props.tone)}`}>{props.label}</span>,
});

const Callout = defineComponent({
  name: 'Callout',
  description: 'Highlighted info, success, warning, or critical alert box.',
  props: z.object({
    title: z.string(),
    text: z.string(),
    tone: Tone,
  }),
  component: ({ props }) => {
    const t = props.tone ?? 'info';
    const cls = t === 'ok' ? 'oui-callout-ok' : t === 'warn' ? 'oui-callout-warn' : t === 'critical' ? 'oui-callout-critical' : '';
    return (
      <div className={`oui-callout ${cls}`}>
        <div className="oui-callout-title">{props.title}</div>
        <div style={{ color: 'var(--muted)' }}>{props.text}</div>
      </div>
    );
  },
});

const CodeBlock = defineComponent({
  name: 'CodeBlock',
  description: 'Syntax-friendly monospace code block.',
  props: z.object({
    code: z.string(),
    language: z.string().optional(),
  }),
  component: ({ props }) => (
    <div className="oui-code-wrap">
      {props.language && <div className="oui-code-lang">{props.language}</div>}
      <pre className="oui-code-pre">{props.code}</pre>
    </div>
  ),
});

const KpiCard = defineComponent({
  name: 'KpiCard',
  description: 'Single KPI metric card with label, prominent value, and optional delta note.',
  props: z.object({
    label: z.string(),
    value: z.string(),
    delta: z.string().optional(),
    tone: Tone,
  }),
  component: ({ props }) => (
    <div className="oui-kpi">
      <span className="oui-kpi-label">{props.label}</span>
      <span className="oui-kpi-val" style={{ color: props.tone ? toneHex(props.tone) : undefined }}>{props.value}</span>
      {props.delta && <span className="oui-kpi-delta">{props.delta}</span>}
    </div>
  ),
});

const Table = defineComponent({
  name: 'Table',
  description: 'Structured table with headers and row arrays.',
  props: z.object({
    columns: z.array(z.string()),
    rows: z.array(z.array(z.string())),
  }),
  component: ({ props }) => (
    <div className="oui-table-wrap">
      <table className="oui-table">
        <thead>
          <tr>
            {(props.columns ?? []).map((col, i) => <th key={i}>{col}</th>)}
          </tr>
        </thead>
        <tbody>
          {(props.rows ?? []).map((row, ri) => (
            <tr key={ri}>
              {(props.columns ?? []).map((_, ci) => <td key={ci}>{row[ci] ?? ''}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ),
});

const KeyValue = defineComponent({
  name: 'KeyValue',
  description: 'Compact key-value specification list.',
  props: z.object({
    items: z.array(z.object({ key: z.string(), value: z.string() })),
  }),
  component: ({ props }) => (
    <div className="oui-kv">
      {(props.items ?? []).flatMap((it, i) => [
        <span key={`k-${i}`} className="oui-kv-k">{it.key}</span>,
        <span key={`v-${i}`} className="oui-kv-v">{it.value}</span>,
      ])}
    </div>
  ),
});

const List = defineComponent({
  name: 'List',
  description: 'Bullet or numbered list of concise items.',
  props: z.object({
    items: z.array(z.string()),
    ordered: z.boolean().optional(),
  }),
  component: ({ props }) =>
    props.ordered ? (
      <ol className="oui-list">{(props.items ?? []).map((it, i) => <li key={i}>{it}</li>)}</ol>
    ) : (
      <ul className="oui-list">{(props.items ?? []).map((it, i) => <li key={i}>{it}</li>)}</ul>
    ),
});

const SeverityBar = defineComponent({
  name: 'SeverityBar',
  description: 'Stacked security severity bar for critical, high, medium, and low counts.',
  props: z.object({
    critical: z.number(),
    high: z.number(),
    medium: z.number(),
    low: z.number(),
  }),
  component: ({ props }) => {
    const total = Math.max(1, props.critical + props.high + props.medium + props.low);
    const segs = [
      { k: 'Critical', v: props.critical, c: '#f87171' },
      { k: 'High', v: props.high, c: '#fb923c' },
      { k: 'Medium', v: props.medium, c: '#fbbf24' },
      { k: 'Low', v: props.low, c: '#38bdf8' },
    ];
    return (
      <div>
        <div className="oui-sev-bar">
          {segs.filter((s) => s.v > 0).map((s) => (
            <div key={s.k} style={{ width: `${(s.v / total) * 100}%`, background: s.c }} />
          ))}
        </div>
        <div className="oui-sev-legend">
          {segs.map((s) => (
            <span key={s.k} style={{ color: s.v > 0 ? s.c : undefined }}>{s.k}: {s.v}</span>
          ))}
        </div>
      </div>
    );
  },
});

const BarChart = defineComponent({
  name: 'BarChart',
  description: 'Horizontal bar chart comparing labeled numeric values.',
  props: z.object({
    title: z.string().optional(),
    items: z.array(z.object({ label: z.string(), value: z.number(), tone: Tone })),
  }),
  component: ({ props }) => {
    const max = Math.max(1, ...(props.items ?? []).map((x) => x.value));
    return (
      <div className="oui-card">
        {props.title && <div className="oui-card-title" style={{ marginBottom: 8 }}>{props.title}</div>}
        <div className="oui-barchart">
          {(props.items ?? []).map((it, i) => (
            <div key={i} className="oui-bar-row">
              <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
              <span className="oui-bar-track">
                <span className="oui-bar-fill" style={{ width: `${Math.max(3, (it.value / max) * 100)}%`, background: toneHex(it.tone ?? 'info') }} />
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>{it.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  },
});

const FindingCard = defineComponent({
  name: 'FindingCard',
  description: 'Security finding card showing rule ID, severity, file path, line, and summary.',
  props: z.object({
    ruleId: z.string(),
    severity: z.enum(['critical', 'high', 'medium', 'low']),
    file: z.string(),
    line: z.number().optional(),
    title: z.string(),
    detail: z.string().optional(),
  }),
  component: ({ props }) => {
    const tone = props.severity === 'critical' ? 'critical' : props.severity === 'high' ? 'warn' : props.severity === 'medium' ? 'warn' : 'info';
    return (
      <div className="oui-finding">
        <div className="oui-finding-top">
          <span className={`oui-badge ${toneClass(tone)}`}>{props.severity.toUpperCase()}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#7dd3fc' }}>{props.ruleId}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{props.title}</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--faint)', fontFamily: 'var(--font-mono)' }}>
          {props.file}{props.line ? `:${props.line}` : ''}
        </div>
        {props.detail && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{props.detail}</div>}
      </div>
    );
  },
});

const RepoCard = defineComponent({
  name: 'RepoCard',
  description: 'Repository summary card with visibility badge, branch, and status.',
  props: z.object({
    name: z.string(),
    visibility: z.enum(['public', 'private']).optional(),
    branch: z.string().optional(),
    status: z.string().optional(),
  }),
  component: ({ props }) => (
    <div className="oui-repo">
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)', fontFamily: 'var(--font-mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {props.name}
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 11, color: 'var(--faint)' }}>
          {props.visibility && (
            <span className={`oui-badge ${props.visibility === 'private' ? 'oui-tone-warn' : 'oui-tone-ok'}`}>
              {props.visibility}
            </span>
          )}
          {props.branch && <span style={{ fontFamily: 'var(--font-mono)' }}>{props.branch}</span>}
        </div>
      </div>
      {props.status && <span className="oui-badge oui-tone-info">{props.status}</span>}
    </div>
  ),
});

const Button = defineComponent({
  name: 'Button',
  description: 'Interactive action button triggering a Composer follow-up prompt or action.',
  props: z.object({
    label: z.string(),
    prompt: z.string().optional(),
    variant: z.enum(['primary', 'secondary']).optional(),
  }),
  component: ({ props }) => {
    const dispatchPrompt = useContext(OpenUiActionContext);
    return (
      <button
        type="button"
        className={`oui-btn ${props.variant === 'primary' ? 'oui-btn-primary' : ''}`}
        onClick={() => {
          const text = props.prompt ?? props.label;
          dispatchPrompt?.(text);
        }}
      >
        {props.label}
      </button>
    );
  },
});

const TagList = defineComponent({
  name: 'TagList',
  description: 'Inline cluster of compact tags.',
  props: z.object({ tags: z.array(z.string()) }),
  component: ({ props }) => (
    <div className="oui-tags">
      {(props.tags ?? []).map((t, i) => <span key={i} className="oui-badge">{t}</span>)}
    </div>
  ),
});

const Tabs = defineComponent({
  name: 'Tabs',
  description: 'Interactive tabbed view switching between text panels.',
  props: z.object({
    tabs: z.array(z.object({ label: z.string(), body: z.string() })),
  }),
  component: ({ props }) => {
    const [idx, setIdx] = useState(0);
    const list = props.tabs ?? [];
    const cur = list[idx] ?? list[0];
    return (
      <div className="oui-card">
        <div className="oui-tabs-head" role="tablist">
          {list.map((t, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === idx}
              className={`oui-tab-btn ${i === idx ? 'oui-tab-btn-active' : ''}`}
              onClick={() => setIdx(i)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {cur && <div style={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'pre-wrap' }}>{cur.body}</div>}
      </div>
    );
  },
});

const Accordion = defineComponent({
  name: 'Accordion',
  description: 'Expandable list of titled detail sections.',
  props: z.object({
    items: z.array(z.object({ title: z.string(), body: z.string() })),
  }),
  component: ({ props }) => {
    const [openIdx, setOpenIdx] = useState<number | null>(null);
    return (
      <div className="oui-stack oui-stack-v" style={{ gap: 5 }}>
        {(props.items ?? []).map((it, i) => {
          const open = openIdx === i;
          return (
            <div key={i} className="oui-acc-item">
              <button
                type="button"
                className="oui-acc-head"
                aria-expanded={open}
                onClick={() => setOpenIdx(open ? null : i)}
              >
                <span>{it.title}</span>
                <span style={{ color: 'var(--faint)' }}>{open ? '−' : '+'}</span>
              </button>
              {open && <div className="oui-acc-body">{it.body}</div>}
            </div>
          );
        })}
      </div>
    );
  },
});

const HeroBanner = defineComponent({
  name: 'HeroBanner',
  description: 'Gradient hero banner with title, subtitle, optional status badge, and accent tone.',
  props: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    badge: z.string().optional(),
    tone: Tone,
  }),
  component: ({ props }) => {
    const t = props.tone ?? 'info';
    const cls = t === 'ok' ? 'oui-hero-ok' : t === 'warn' ? 'oui-hero-warn' : t === 'critical' ? 'oui-hero-critical' : '';
    return (
      <div className={`oui-hero ${cls}`}>
        <div className="oui-hero-top">
          <div className="oui-hero-title">{props.title}</div>
          {props.badge && <span className={`oui-badge ${toneClass(t)}`}>{props.badge}</span>}
        </div>
        {props.subtitle && <div className="oui-hero-sub">{props.subtitle}</div>}
      </div>
    );
  },
});

const StatRing = defineComponent({
  name: 'StatRing',
  description: 'Circular SVG progress/score ring showing value out of max with label and subtitle.',
  props: z.object({
    label: z.string(),
    value: z.number(),
    max: z.number().optional(),
    tone: Tone,
    subtitle: z.string().optional(),
  }),
  component: ({ props }) => {
    const max = Math.max(1, props.max ?? 100);
    const pct = Math.max(0, Math.min(100, (props.value / max) * 100));
    const r = 18;
    const c = 2 * Math.PI * r;
    const dash = (pct / 100) * c;
    const hex = toneHex(props.tone ?? 'info');
    return (
      <div className="oui-ring-card">
        <svg width={44} height={44} viewBox="0 0 44 44" aria-hidden="true" style={{ flexShrink: 0 }}>
          <circle cx={22} cy={22} r={r} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth={4} />
          <circle
            cx={22}
            cy={22}
            r={r}
            fill="none"
            stroke={hex}
            strokeWidth={4}
            strokeDasharray={`${dash} ${c}`}
            strokeLinecap="round"
            transform="rotate(-90 22 22)"
          />
          <text x={22} y={26} textAnchor="middle" fill="#f8fafc" fontSize={11} fontWeight={700} fontFamily="var(--font-mono)">
            {Math.round(pct)}%
          </text>
        </svg>
        <div style={{ minWidth: 0 }}>
          <div className="oui-ring-label">{props.label}</div>
          <div className="oui-ring-sub" style={{ fontFamily: 'var(--font-mono)' }}>
            {props.value} / {max}{props.subtitle ? ` · ${props.subtitle}` : ''}
          </div>
        </div>
      </div>
    );
  },
});

const DonutChart = defineComponent({
  name: 'DonutChart',
  description: 'Pure SVG donut chart with color-coded legend and percentages.',
  props: z.object({
    title: z.string().optional(),
    items: z.array(z.object({ label: z.string(), value: z.number(), tone: Tone })),
  }),
  component: ({ props }) => {
    const list = (props.items ?? []).filter((x) => x.value > 0);
    const total = Math.max(1, list.reduce((s, x) => s + x.value, 0));
    const r = 24;
    const c = 2 * Math.PI * r;
    let offset = 0;
    return (
      <div className="oui-card">
        {props.title && <div className="oui-card-title" style={{ marginBottom: 8 }}>{props.title}</div>}
        <div className="oui-donut-wrap">
          <svg width={64} height={64} viewBox="0 0 64 64" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx={32} cy={32} r={r} fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth={8} />
            {list.map((it, i) => {
              const seg = (it.value / total) * c;
              const dashOffset = -offset;
              offset += seg;
              return (
                <circle
                  key={i}
                  cx={32}
                  cy={32}
                  r={r}
                  fill="none"
                  stroke={toneHex(it.tone ?? 'info')}
                  strokeWidth={8}
                  strokeDasharray={`${seg} ${c}`}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 32 32)"
                />
              );
            })}
            <text x={32} y={36} textAnchor="middle" fill="#f8fafc" fontSize={12} fontWeight={700} fontFamily="var(--font-mono)">
              {total}
            </text>
          </svg>
          <div className="oui-donut-legend">
            {list.map((it, i) => (
              <div key={i} className="oui-donut-row">
                <span className="oui-donut-dot" style={{ background: toneHex(it.tone ?? 'info') }} />
                <span style={{ flex: 1 }}>{it.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>
                  {it.value} ({Math.round((it.value / total) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  },
});

const StepsTimeline = defineComponent({
  name: 'StepsTimeline',
  description: 'Vertical connected timeline showing ordered steps and their status.',
  props: z.object({
    steps: z.array(
      z.object({
        title: z.string(),
        detail: z.string().optional(),
        status: z.enum(['done', 'active', 'pending', 'warn']).optional(),
      }),
    ),
  }),
  component: ({ props }) => {
    const list = props.steps ?? [];
    return (
      <div className="oui-steps">
        {list.map((st, i) => {
          const s = st.status ?? 'pending';
          const dotCls = s === 'done' ? 'oui-step-dot-done' : s === 'active' ? 'oui-step-dot-active' : s === 'warn' ? 'oui-step-dot-warn' : '';
          return (
            <div key={i} className="oui-step">
              <div className="oui-step-rail">
                <span className={`oui-step-dot ${dotCls}`} />
                {i < list.length - 1 && <span className="oui-step-line" />}
              </div>
              <div className="oui-step-body">
                <div className="oui-step-title">{st.title}</div>
                {st.detail && <div className="oui-step-detail">{st.detail}</div>}
              </div>
            </div>
          );
        })}
      </div>
    );
  },
});

const CompareCard = defineComponent({
  name: 'CompareCard',
  description: 'Side-by-side Before vs After comparison card (ideal for security fixes and diffs).',
  props: z.object({
    title: z.string(),
    beforeLabel: z.string().optional(),
    beforeText: z.string(),
    afterLabel: z.string().optional(),
    afterText: z.string(),
  }),
  component: ({ props }) => (
    <div className="oui-card">
      <div className="oui-card-title" style={{ marginBottom: 7 }}>{props.title}</div>
      <div className="oui-compare">
        <div className="oui-compare-pane oui-compare-before">
          <div style={{ fontSize: 10, opacity: 0.8, marginBottom: 4 }}>{props.beforeLabel ?? 'BEFORE'}</div>
          {props.beforeText}
        </div>
        <div className="oui-compare-pane oui-compare-after">
          <div style={{ fontSize: 10, opacity: 0.8, marginBottom: 4 }}>{props.afterLabel ?? 'AFTER'}</div>
          {props.afterText}
        </div>
      </div>
    </div>
  ),
});

const MetricRow = defineComponent({
  name: 'MetricRow',
  description: 'Compact horizontal strip of inline metric pills.',
  props: z.object({
    items: z.array(z.object({ label: z.string(), value: z.string(), tone: Tone })),
  }),
  component: ({ props }) => (
    <div className="oui-metric-row">
      {(props.items ?? []).map((it, i) => (
        <span key={i} className="oui-metric-pill">
          <span style={{ color: 'var(--faint)' }}>{it.label}</span>
          <strong style={{ fontFamily: 'var(--font-mono)', color: toneHex(it.tone ?? 'info') }}>{it.value}</strong>
        </span>
      ))}
    </div>
  ),
});

export const gateloomLibrary = createLibrary({
  root: 'Stack',
  components: [
    Stack,
    Grid,
    Card,
    Section,
    Divider,
    HeroBanner,
    Heading,
    Text,
    Badge,
    Callout,
    CodeBlock,
    KpiCard,
    StatRing,
    DonutChart,
    MetricRow,
    Table,
    KeyValue,
    List,
    SeverityBar,
    BarChart,
    StepsTimeline,
    CompareCard,
    FindingCard,
    RepoCard,
    Button,
    TagList,
    Tabs,
    Accordion,
  ],
});

/** Extracts pure OpenUI Lang source (stripping optional ```openui / ```ui fences). */
export function extractOpenUiSource(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:openui|ui|openui-lang)?\s*\n([\s\S]*?)(?:\n```|$)/i);
  if (fenced && /(?:^|\n)\s*root\s*=\s*[A-Z]\w*\s*\(/.test(fenced[1])) {
    return fenced[1].trim();
  }
  if (/(?:^|\n)\s*root\s*=\s*[A-Z]\w*\s*\(/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/** Quick check whether a message contains streaming or complete OpenUI Lang statements. */
export function isOpenUiLang(raw: string): boolean {
  return extractOpenUiSource(raw) !== null;
}

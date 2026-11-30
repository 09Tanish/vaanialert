import { Bot, CloudRain, FileAudio, ListChecks, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '../../hooks/useApp'
import type { Provenance } from '../../types/api'

type Tone = 'live' | 'ai' | 'rules' | 'sim' | 'user'
const TONE: Record<Tone, string> = {
  live: 'bg-safety-50 text-safety',
  ai: 'bg-navy text-white',
  rules: 'bg-slate-100 text-navy',
  sim: 'bg-vaani-50 text-vaani',
  user: 'bg-sky-50 text-sky-700',
}

/** Shows where each part of the result came from: live input, AI, rules, or simulated demo data. */
export function ProvenanceCard({ p }: { p: Provenance }) {
  const { t } = useApp()
  const tag = (tone: Tone, label: string) => <span className={`chip shrink-0 ${TONE[tone]}`}>{label}</span>

  const transcript: [string, ReactNode] = ({
    browser: [t('src_browser'), tag('live', t('tag_live'))],
    server: [t('src_server'), tag('live', t('tag_live'))],
    manual: [t('src_manual'), tag('user', t('tag_user'))],
    demo_sample: [t('src_demo'), tag('sim', t('tag_simulated'))],
  } as Record<string, [string, ReactNode]>)[p.transcript_source as string] ?? [p.transcript_source, null]

  const analysis: [string, ReactNode] = ({
    ai: [`${t('an_ai')}${p.analysis_model ? ` (${p.analysis_model})` : ''}`, tag('ai', t('tag_ai'))],
    rules: [t('an_rules'), tag('rules', t('tag_rules'))],
    rules_fallback: [t('an_fallback'), tag('rules', t('tag_rules'))],
    seed: [t('an_seed'), tag('sim', t('tag_simulated'))],
  } as Record<string, [string, ReactNode]>)[p.analysis]

  const reportsTag = p.demo_reports > 0 ? tag('sim', t('tag_simulated')) : p.live_reports > 0 ? tag('live', t('tag_live')) : null

  return (
    <section className="card p-4" data-testid="provenance">
      <h3 className="mb-3 font-semibold">{t('prov_title')}</h3>
      <dl className="space-y-3 text-sm">
        <Row icon={<FileAudio size={16} />} label={t('prov_transcript')} value={transcript[0]} tag={transcript[1]} testid="prov-transcript" />
        <Row icon={<Bot size={16} />} label={t('prov_analysis')} value={analysis[0]} tag={analysis[1]} testid="prov-analysis" />
        <Row
          icon={<Users size={16} />}
          label={t('prov_reports')}
          value={t('reports_counts', { live: p.live_reports, demo: p.demo_reports })}
          tag={reportsTag}
          testid="prov-reports"
        />
        {p.rainfall !== 'none' && (
          <Row
            icon={<CloudRain size={16} />}
            label={t('prov_rain')}
            value={p.rainfall === 'simulated' ? t('rain_simulated') : t('rain_live')}
            tag={p.rainfall === 'simulated' ? tag('sim', t('tag_simulated')) : tag('live', t('tag_live'))}
          />
        )}
        <Row icon={<ListChecks size={16} />} label={t('recommended')} value={t('prov_actions')} tag={tag('rules', t('tag_rules'))} />
      </dl>
    </section>
  )
}

function Row({ icon, label, value, tag, testid }: { icon: ReactNode; label: string; value: string; tag: ReactNode; testid?: string }) {
  return (
    <div className="flex items-start gap-3" data-testid={testid}>
      <span className="mt-0.5 text-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-muted">{label}</dt>
        <dd className="font-medium leading-snug">{value}</dd>
      </div>
      {tag}
    </div>
  )
}

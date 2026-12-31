import { useState, type ReactNode } from 'react'
import { formatDuration, formatMinutes, formatRecordDate } from '../presentation/format'
import { handicapName } from '../domain/shogi/handicap'
import { cpuShortName } from '../domain/cpu/opponent'
import { calculateStats } from '../domain/record/history'
import { paginate } from '../presentation/paginate'
import { resultLabel } from '../presentation/resultLabel'
import { isReplayable } from '../domain/record/gameRecord'
import type { GameRecord } from '../domain/record/types'
import { Button } from './Button'
import './HistoryPanel.css'

export interface HistoryPanelProps {
  records: readonly GameRecord[]
  onRequestDelete: (record: GameRecord) => void
  onRequestClearAll: () => void
  /** 渡すと、moves のある記録に「再生」ボタンが出る */
  onReplay?: (record: GameRecord) => void
  /** 記録がないときに、最初の対局を始める。渡さなければ（対局中など）出さない */
  onStartFirst?: () => void
  /** 見出しの行に置く操作。記録が無いときも出す */
  extraActions?: ReactNode
}

export function HistoryPanel({
  records,
  onRequestDelete,
  onRequestClearAll,
  onReplay,
  onStartFirst,
  extraActions
}: HistoryPanelProps) {
  const [showStats, setShowStats] = useState(true)
  const [requestedPage, setRequestedPage] = useState(1)

  if (records.length === 0) {
    return (
      <div className="history-panel__empty">
        <p>まだ対局の記録がありません</p>
        <p className="history-panel__hint">対局が終わると、結果と統計がここに表示されます</p>
        {onStartFirst && (
          <Button kind="primary" onClick={onStartFirst}>
            最初の1局を指す
          </Button>
        )}
        {extraActions}
      </div>
    )
  }

  const { items, page, totalPages } = paginate(records, requestedPage)
  const stats = calculateStats(records)
  // 統計は 9 項目を、見出し付きの 3 つのまとまりに分ける（リデザイン #100、デザイン 08）
  const statGroups = [
    {
      id: 'result',
      title: '勝敗',
      items: [
        { label: '先手の勝率', value: `${stats.senteWinRate}%` },
        { label: '後手の勝率', value: `${stats.goteWinRate}%` },
        { label: '引き分け', value: `${stats.draws}局` }
      ]
    },
    {
      id: 'reason',
      title: '終局の理由',
      items: [
        { label: '詰み', value: `${stats.checkmates}局` },
        { label: '投了', value: `${stats.resigns}局` },
        { label: '連続王手', value: `${stats.perpetualChecks}局` },
        { label: '時間切れ', value: `${stats.timeouts}局` }
      ]
    },
    {
      id: 'average',
      title: '平均',
      items: [
        { label: '平均手数', value: `${stats.averageMoves}手` },
        { label: '平均対局時間', value: formatMinutes(stats.averageSeconds) }
      ]
    }
  ]

  return (
    <div className="history-panel">
      <div className="history-panel__header">
        <h2 className="history-panel__title">これまでの{records.length}局</h2>
        <div className="history-panel__tools">
          {extraActions}
          <Button kind="quiet" size="sm" onClick={() => setShowStats((shown) => !shown)}>
            {showStats ? '統計を隠す' : '統計を表示'}
          </Button>
        </div>
      </div>

      {showStats && (
        <div className="history-panel__stats">
          {statGroups.map((group) => (
            <div
              key={group.id}
              role="group"
              aria-labelledby={`history-stats-${group.id}`}
              className="history-panel__stat-group"
            >
              <h3 id={`history-stats-${group.id}`} className="history-panel__stat-title">
                {group.title}
              </h3>
              {group.items.map(({ label, value }) => (
                <div key={label} className="history-panel__stat">
                  <span className="history-panel__stat-label">{label}</span>
                  <span className="history-panel__stat-value">{value}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <ul className="history-panel__list">
        {items.map((record) => {
          const date = formatRecordDate(record.startedAt)
          const result = resultLabel(record)
          return (
            <li key={record.id} className="history-panel__row">
              <span
                className="history-panel__mark"
                data-winner={record.winner ?? 'draw'}
                aria-hidden="true"
              />
              <div className="history-panel__info">
                <span className="history-panel__result" title={result}>
                  {result}
                </span>
                <div className="history-panel__meta">
                  {record.handicap && <span>{handicapName(record.handicap)}</span>}
                  {record.cpu && <span>{cpuShortName(record.cpu)}</span>}
                  <span>{date}</span>
                  <span>{record.totalMoves}手</span>
                  <span>{formatDuration(record.elapsedSeconds)}</span>
                </div>
              </div>
              <div className="history-panel__actions">
                {onReplay && isReplayable(record) && (
                  <button
                    type="button"
                    className="history-panel__replay"
                    aria-label={`${date} の対局を再生`}
                    onClick={() => onReplay(record)}
                  >
                    再生
                  </button>
                )}
                <button
                  type="button"
                  className="history-panel__delete"
                  aria-label={`${date} の対局を削除`}
                  onClick={() => onRequestDelete(record)}
                >
                  削除
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="history-panel__footer">
        {totalPages > 1 && (
          <div className="history-panel__pager">
            <button
              type="button"
              className="history-panel__page-button"
              disabled={page === 1}
              onClick={() => setRequestedPage(page - 1)}
            >
              前へ
            </button>
            <span>
              {page} / {totalPages} ページ
            </span>
            <button
              type="button"
              className="history-panel__page-button"
              disabled={page === totalPages}
              onClick={() => setRequestedPage(page + 1)}
            >
              次へ
            </button>
          </div>
        )}

        <Button
          kind="danger-quiet"
          size="sm"
          className="history-panel__clear"
          onClick={onRequestClearAll}
        >
          履歴をすべて削除
        </Button>
      </div>
    </div>
  )
}

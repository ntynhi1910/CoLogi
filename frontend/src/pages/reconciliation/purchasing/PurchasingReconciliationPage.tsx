
import { useCallback, useState, type ReactNode } from 'react'
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'

import { useAuth } from '../../../contexts/useAuth'
import { apiRequest, getToken } from '../../../services/api/client'
import { useDssQuery } from '../../../services/dss/useDssQuery'
import { deliveryDate, runTime } from '../../../components/dss/f1Display'

import ReconciliationWorkspace from '../../ReconciliationWorkspace'

import {
  ReconciliationFilters,
  type ReconciliationOverviewData,
  type ReconciliationPlanRow,
} from '../components/ReconciliationOverviewSections'

import './PurchasingReconciliationPage.css'

/* ==========================================
   TYPES
   ========================================== */

type Quantity = number | string | null

type Tab = 'performance' | 'goods' | 'reports'

type Overview = ReconciliationOverviewData & {
  mode: string
  trends: (
    Record<string, Quantity> & {
      date: string
    }
  )[]
  templates: Record<string, Record<string, Quantity>>
}

type IconName =
  | 'activity'
  | 'calendar'
  | 'package'
  | 'clipboard'
  | 'truck'
  | 'clock'
  | 'warning'
  | 'check'
  | 'report'
  | 'chart'
  | 'filter'
  | 'reset'
  | 'chevron'
  | 'arrow'
  | 'back'
  | 'download'
  | 'print'

const ROOT = '/purchasing/reconciliation'

/* ==========================================
   ICONS
   ========================================== */

function Icon({
  name,
  size = 20,
}: {
  name: IconName
  size?: number
}) {
  const paths: Record<IconName, ReactNode> = {
    activity: (
      <path d="M3 12h4l3-8 4 16 3-8h4" />
    ),

    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 2v6M17 2v6M3 10h18" />
      </>
    ),

    package: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="M3 8v9l9 5 9-5V8M12 13v9" />
      </>
    ),

    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <rect x="9" y="2" width="6" height="4" rx="1" />
        <path d="m9 13 2 2 4-4" />
      </>
    ),

    truck: (
      <>
        <path d="M2 5h12v12H2zM14 9h4l4 4v4h-8" />
        <circle cx="6" cy="18" r="2" fill="white" />
        <circle cx="18" cy="18" r="2" fill="white" />
      </>
    ),

    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 2" />
      </>
    ),

    warning: (
      <>
        <path d="M12 3 2 21h20L12 3Z" />
        <path d="M12 9v5M12 17h.01" />
      </>
    ),

    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),

    report: (
      <>
        <path d="M14 2H5v20h14V7zM14 2v5h5" />
        <path d="M8 17v-3m4 3v-7m4 7v-5" />
      </>
    ),

    chart: (
      <path d="M3 3v18h18M7 15l5-5 4 3 5-8" />
    ),

    filter: (
      <>
        <path d="M4 7h16M4 12h16M4 17h16" />
        <circle cx="8" cy="7" r="2" fill="white" />
        <circle cx="16" cy="12" r="2" fill="white" />
        <circle cx="10" cy="17" r="2" fill="white" />
      </>
    ),

    reset: (
      <path d="M3 10a9 9 0 1 1 2 8M3 3v7h7" />
    ),

    chevron: (
      <path d="m6 9 6 6 6-6" />
    ),

    arrow: (
      <path d="M4 12h15m-6-6 6 6-6 6" />
    ),

    back: (
      <path d="M20 12H4M10 6l-6 6 6 6" />
    ),

    download: (
      <path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" />
    ),

    print: (
      <>
        <path d="M7 8V3h10v5M7 17H3V9h18v8h-4" />
        <path d="M7 14h10v7H7zM17 11h.01" />
      </>
    ),
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

/* ==========================================
   FORMATTERS
   ========================================== */

const numberFormat = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 3,
})

function numeric(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return null
  }

  if (
    typeof value !== 'string' &&
    typeof value !== 'number'
  ) {
    return null
  }

  const result = Number(value)

  return Number.isFinite(result) ? result : null
}

function formatValue(
  value: unknown,
  suffix = '',
) {
  const number = numeric(value)

  return number === null
    ? '—'
    : numberFormat.format(number) + suffix
}

const statusLabels: Record<string, string> = {
  AWAITING_EXECUTION: 'Chờ thực hiện',
  IN_PROGRESS: 'Đang thực hiện',
  PENDING_RECONCILIATION: 'Chờ đối soát',
  RECONCILED: 'Đã đối soát',
  COMPLETED: 'Hoàn thành',
  EXCEPTION: 'Có ngoại lệ',
  HISTORY: 'Phiên bản lịch sử',
  UNAVAILABLE: 'Chưa đối soát',
  OPEN: 'Chờ xử lý',
  EVIDENCE_REQUESTED: 'Chờ bổ sung bằng chứng',
  RESOLVED: 'Đã xử lý',
}

function methodName(template: string) {
  if (template === 'DIRECT') {
    return 'Giao trực tiếp'
  }

  if (template === 'HUB') {
    return 'Giao qua Hub'
  }

  return template
}

function modeName(mode: string) {
  if (mode === 'CAPSTONE') return 'Capstone'
  if (mode === 'SIMULATION') return 'Mô phỏng'

  return 'Vận hành'
}

function StatusBadge({
  status,
}: {
  status: string
}) {
  return (
    <span
      className="pcr-status"
      data-status={status}
    >
      <i />

      {statusLabels[status] ?? status}
    </span>
  )
}

/* ==========================================
   KPI CARD
   ========================================== */

function KpiCard({
  label,
  value,
  description,
  icon,
  suffix = '',
  tone = 'green',
  percentage = false,
}: {
  label: string
  value: Quantity | undefined
  description: string
  icon: IconName
  suffix?: string
  tone?: 'green' | 'amber'
  percentage?: boolean
}) {
  const number = numeric(value)

  const ringValue = number === null
    ? 0
    : Math.max(0, Math.min(100, number))

  return (
    <article
      className="pcr-kpi-card"
      data-tone={tone}
    >
      <div className="pcr-kpi-icon">
        <Icon name={icon} size={21} />
      </div>

      <span className="pcr-kpi-label">
        {label}
      </span>

      <div className="pcr-kpi-main">
        <strong>
          {formatValue(value, suffix)}
        </strong>

        {percentage && (
          <svg
            className="pcr-kpi-ring"
            viewBox="0 0 60 60"
            role="img"
            aria-label={
              number === null
                ? 'Chưa đủ dữ liệu'
                : formatValue(number, '%')
            }
          >
            <circle
              cx="30"
              cy="30"
              r="23"
              fill="none"
              stroke="#e4ece6"
              strokeWidth="6"
            />

            {number !== null && (
              <circle
                cx="30"
                cy="30"
                r="23"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${ringValue * 1.445} 144.5`}
                transform="rotate(-90 30 30)"
              />
            )}

            <text
              x="30"
              y="33"
              textAnchor="middle"
              fill="currentColor"
              fontSize="9"
            >
              {number === null
                ? 'N/A'
                : formatValue(number, '%')}
            </text>
          </svg>
        )}
      </div>

      <small>
        {number === null
          ? 'Chưa đủ dữ liệu thực hiện'
          : description}
      </small>
    </article>
  )
}

/* ==========================================
   RECEIPT TREND
   ========================================== */

function ReceiptTrend({
  trends,
}: {
  trends: Overview['trends']
}) {
  const rows = [...trends]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7)

  const hasData = rows.some(
    row => numeric(row.received_kg) !== null,
  )

  const maxValue = Math.max(
    1,
    ...rows.map(
      row => numeric(row.received_kg) ?? 0,
    ),
  )

  return (
    <section className="pcr-panel">
      <div className="pcr-panel-heading">
        <div>
          <h2>Xu hướng nhận hàng</h2>

          <p>
            Khối lượng thực nhận theo ngày (kg).
          </p>
        </div>

        <span className="pcr-count">
          Tối đa 7 ngày
        </span>
      </div>

      {!hasData ? (
        <div className="pcr-chart-empty">
          <div className="pcr-empty-icon">
            <Icon name="chart" size={28} />
          </div>

          <strong>
            Chưa có dữ liệu nhận hàng
          </strong>

          <p>
            Biểu đồ sẽ được cập nhật khi có
            kết quả kiểm nhận hợp lệ.
          </p>
        </div>
      ) : (
        <div className="pcr-trend-chart">
          <div className="pcr-chart-axis">
            {[1, .75, .5, .25, 0].map(ratio => (
              <span key={ratio}>
                {formatValue(maxValue * ratio)}
              </span>
            ))}
          </div>

          <div className="pcr-chart-plot">
            <div className="pcr-chart-grid-lines">
              {[0, 1, 2, 3, 4].map(index => (
                <span key={index} />
              ))}
            </div>

            <div className="pcr-chart-columns">
              {rows.map(row => {
                const value = numeric(row.received_kg)

                return (
                  <div
                    className="pcr-chart-column"
                    key={row.date}
                  >
                    <div className="pcr-chart-track">
                      {value === null ? (
                        <span>—</span>
                      ) : (
                        <div
                          className="pcr-chart-bar"
                          style={{
                            height:
                              `${Math.max(0, value) / maxValue * 100}%`,
                          }}
                          title={
                            `${deliveryDate(row.date)}: ${formatValue(value, ' kg')}`
                          }
                        >
                          <span>
                            {formatValue(value)}
                          </span>
                        </div>
                      )}
                    </div>

                    <small>
                      {deliveryDate(row.date).slice(0, 5)}
                    </small>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      <div className="pcr-chart-footer">
        <span className="pcr-chart-key">
          <i />
          Khối lượng đã nhận
        </span>

        <span>Đơn vị: kg</span>
      </div>
    </section>
  )
}

/* ==========================================
   DIRECT / HUB
   ========================================== */

function MethodChart({
  templates,
}: {
  templates: Overview['templates']
}) {
  const direct = templates.DIRECT
  const hub = templates.HUB

  const directCount = numeric(direct?.final_plans)
  const hubCount = numeric(hub?.final_plans)

  const total =
    directCount !== null && hubCount !== null
      ? directCount + hubCount
      : null

  const directPct =
    total !== null &&
    total > 0 &&
    directCount !== null
      ? directCount / total * 100
      : null

  const hubPct =
    directPct === null ? null : 100 - directPct

  return (
    <section className="pcr-panel">
      <div className="pcr-panel-heading">
        <div>
          <h2>Phương án vận chuyển</h2>
          <p>Phân bổ kế hoạch giao nhận hiện hành.</p>
        </div>
      </div>

      <div className="pcr-method-chart">
        <svg
          className="pcr-donut"
          viewBox="0 0 160 160"
          role="img"
          aria-label="Phân bổ phương án vận chuyển"
        >
          <circle
            cx="80"
            cy="80"
            r="61"
            fill="none"
            stroke="#e4ece6"
            strokeWidth="17"
          />

          {directPct !== null && (
            <>
              <circle
                cx="80"
                cy="80"
                r="61"
                fill="none"
                stroke="#b8d6c1"
                strokeWidth="17"
              />

              <circle
                cx="80"
                cy="80"
                r="61"
                fill="none"
                stroke="#32865b"
                strokeWidth="17"
                strokeDasharray={`${directPct * 3.8327} 383.27`}
                transform="rotate(-90 80 80)"
              />
            </>
          )}

          <text
            x="80"
            y="80"
            textAnchor="middle"
            fontSize="30"
            fontWeight="750"
            fill="#183b29"
          >
            {formatValue(total)}
          </text>

          <text
            x="80"
            y="99"
            textAnchor="middle"
            fontSize="11"
            fill="#718378"
          >
            Kế hoạch
          </text>
        </svg>

        <div className="pcr-method-legend">
          <div>
            <span>
              <i data-method="direct" />
              Giao trực tiếp
            </span>

            <strong>
              {formatValue(directCount)}

              <small>
                {formatValue(directPct, '%')}
              </small>
            </strong>
          </div>

          <div>
            <span>
              <i data-method="hub" />
              Giao qua Hub
            </span>

            <strong>
              {formatValue(hubCount)}

              <small>
                {formatValue(hubPct, '%')}
              </small>
            </strong>
          </div>
        </div>
      </div>

      <table className="pcr-method-table">
        <thead>
          <tr>
            <th>Chỉ số</th>
            <th>Trực tiếp</th>
            <th>Qua Hub</th>
          </tr>
        </thead>

        <tbody>
          <tr>
            <td>Đã nhận</td>

            <td>
              {formatValue(direct?.received_kg, ' kg')}
            </td>

            <td>
              {formatValue(hub?.received_kg, ' kg')}
            </td>
          </tr>

          <tr>
            <td>Giao đúng hạn</td>

            <td>
              {formatValue(direct?.on_time_delivery_pct, '%')}
            </td>

            <td>
              {formatValue(hub?.on_time_delivery_pct, '%')}
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  )
}

/* ==========================================
   EXECUTION PROGRESS
   ========================================== */

function PlanExecutionProgress({
  plans,
}: {
  plans: ReconciliationPlanRow[]
}) {
  const [params] = useSearchParams()

  const currentPlans = plans.filter(
    plan => plan.current,
  )

  const groups: {
    key: string
    label: string
    icon: IconName
    statuses: string[]
  }[] = [
    {
      key: 'pending',
      label: 'Chờ thực hiện',
      icon: 'clock',
      statuses: ['AWAITING_EXECUTION'],
    },

    {
      key: 'progress',
      label: 'Đang thực hiện',
      icon: 'truck',
      statuses: [
        'IN_PROGRESS',
        'PENDING_RECONCILIATION',
        'RECONCILED',
      ],
    },

    {
      key: 'completed',
      label: 'Hoàn thành',
      icon: 'check',
      statuses: ['COMPLETED'],
    },

    {
      key: 'exception',
      label: 'Có ngoại lệ',
      icon: 'warning',
      statuses: ['EXCEPTION'],
    },
  ]

  const total = currentPlans.length

  const items = groups.map(group => ({
    ...group,
    count: currentPlans.filter(plan =>
      group.statuses.includes(plan.status),
    ).length,
  }))

  const completed =
    items.find(item => item.key === 'completed')
      ?.count ?? 0

  const classified = items.reduce(
    (sum, item) => sum + item.count,
    0,
  )

  const other = Math.max(0, total - classified)

  const nextParams = new URLSearchParams(params)
  nextParams.set('tab', 'goods')

  return (
    <section className="pcr-panel">
      <div className="pcr-panel-heading">
        <div>
          <h2>Tiến độ thực hiện kế hoạch</h2>

          <p>
            Trạng thái các kế hoạch giao nhận hiện hành.
          </p>
        </div>

        <Link
          className="pcr-text-link"
          to={`${ROOT}?${nextParams.toString()}`}
        >
          Xem đối soát
          <Icon name="arrow" size={17} />
        </Link>
      </div>

      <div className="pcr-progress-grid">
        {items.map(item => (
          <article
            className="pcr-progress-card"
            data-tone={item.key}
            key={item.key}
          >
            <div className="pcr-progress-icon">
              <Icon name={item.icon} size={22} />
            </div>

            <strong>{item.count}</strong>

            <span>{item.label}</span>
          </article>
        ))}
      </div>

      {total > 0 ? (
        <div className="pcr-progress-summary">
          <div className="pcr-progress-head">
            <span>Tiến độ hoàn thành</span>

            <strong>
              {formatValue(completed / total * 100, '%')}
            </strong>
          </div>

          <div
            className="pcr-progress-bar"
            role="img"
            aria-label={
              items.map(item =>
                `${item.label}: ${item.count}`,
              ).join(', ') +
              `, Trạng thái khác: ${other}`
            }
          >
            {items.map(item => (
              <div
                key={item.key}
                data-tone={item.key}
                style={{
                  width: `${item.count / total * 100}%`,
                }}
                title={`${item.label}: ${item.count}`}
              />
            ))}

            {other > 0 && (
              <div
                data-tone="other"
                style={{
                  width: `${other / total * 100}%`,
                }}
                title={`Trạng thái khác: ${other}`}
              />
            )}
          </div>

          <div className="pcr-progress-footer">
            <span>
              Tổng số: {total} kế hoạch
            </span>

            <span>
              {completed}/{total} kế hoạch hoàn thành
            </span>
          </div>

          {other > 0 && (
            <small>
              {other} kế hoạch thuộc trạng thái khác.
            </small>
          )}
        </div>
      ) : (
        <p className="pcr-empty-text">
          Chưa có kế hoạch hiện hành trong phạm vi bộ lọc.
        </p>
      )}
    </section>
  )
}

/* ==========================================
   PLAN TABLE
   ========================================== */

function PurchasingPlanTable({
  plans,
  mode,
  report = false,
}: {
  plans: ReconciliationPlanRow[]
  mode: string
  report?: boolean
}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()

  function detailPath(plan: ReconciliationPlanRow) {
    const next = new URLSearchParams(params)

    next.set('tab', 'goods')
    next.set('mode', mode)

    return (
      `${ROOT}/${encodeURIComponent(plan.code)}` +
      `?${next.toString()}`
    )
  }

  return (
    <section className="pcr-panel">
      <div className="pcr-panel-heading">
        <div>
          <h2>
            {report
              ? 'Chi tiết theo kế hoạch'
              : 'Danh sách đối soát giao nhận'}
          </h2>

          <p>
            {report
              ? 'Số liệu tổng hợp theo bộ lọc hiện tại.'
              : 'Chọn kế hoạch để xem kết quả kiểm nhận và chênh lệch giao nhận.'}
          </p>
        </div>

        <span className="pcr-count">
          {plans.length} kế hoạch
        </span>
      </div>

      <div className="pcr-table-scroll">
        <table className="pcr-table">
          <thead>
            <tr>
              <th scope="col">Phương án</th>
              <th scope="col">Ngày giao</th>

              {!report && (
                <th scope="col">Vận chuyển</th>
              )}

              <th scope="col">Nhu cầu</th>
              <th scope="col">Kế hoạch (kg)</th>
              <th scope="col">Đã nhận (kg)</th>

              {report && (
                <th scope="col">Chi phí thực tế</th>
              )}

              <th scope="col">Trạng thái</th>
            </tr>
          </thead>

          <tbody>
            {plans.map(plan => (
              <tr
                key={plan.code}
                className={
                  report ? undefined : 'pcr-clickable-row'
                }
                onClick={report ? undefined : event => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest('a')
                  ) {
                    return
                  }

                  navigate(detailPath(plan))
                }}
              >
                <td>
                  {report ? (
                    <strong className="pcr-plan-name">
                      {methodName(plan.template)}
                    </strong>
                  ) : (
                    <Link
                      to={detailPath(plan)}
                      className="pcr-plan-name"
                      aria-label={`Xem chi tiết kế hoạch ${plan.code}`}
                    >
                      {methodName(plan.template)}
                    </Link>
                  )}

                  <small
                    className="pcr-plan-code"
                    title={plan.code}
                  >
                    {plan.code.slice(0, 8)}… · v{plan.version}
                  </small>
                </td>

                <td>
                  {deliveryDate(plan.date)}
                </td>

                {!report && (
                  <td>
                    <div className="pcr-provider">
                      <strong>
                        {plan.provider?.code || '—'}
                      </strong>

                      <small>
                        {plan.provider?.name}
                      </small>
                    </div>
                  </td>
                )}

                <td className="pcr-number">
                  {formatValue(plan.demands)}
                </td>

                <td className="pcr-number">
                  {formatValue(plan.planned_kg)}
                </td>

                <td className="pcr-number">
                  {formatValue(plan.received_kg)}
                </td>

                {report && (
                  <td className="pcr-number">
                    {formatValue(plan.cost?.actual_vnd, ' đ')}
                  </td>
                )}

                <td className="pcr-status-cell">
                  <StatusBadge
                    status={
                      plan.current ? plan.status : 'HISTORY'
                    }
                  />
                </td>
              </tr>
            ))}

            {plans.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <div className="pcr-chart-empty">
                    <Icon name="clipboard" size={28} />

                    <strong>
                      Chưa có kế hoạch phù hợp
                    </strong>

                    <p>
                      Thử thay đổi hoặc đặt lại bộ lọc.
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/* ==========================================
   PERFORMANCE
   ========================================== */

function PurchasingPerformance({
  overview,
  mode,
}: {
  overview: Overview
  mode: string
}) {
  const kpis = overview.kpis

  return (
    <div className="pcr-content">
      <div className="pcr-section-heading">
        <h2>Tổng quan hiệu suất</h2>

        <span className="pcr-mode">
          {modeName(mode)}
        </span>
      </div>

      <div className="pcr-kpi-grid">
        <KpiCard
          label="Kế hoạch giao nhận"
          value={kpis.final_plans}
          description="Kế hoạch hiện hành"
          icon="calendar"
        />

        <KpiCard
          label="Nhu cầu giao nhận"
          value={kpis.demands}
          description="Trong phạm vi mua hàng"
          icon="package"
        />

        <KpiCard
          label="Khối lượng đã nhận"
          value={kpis.received_kg}
          suffix=" kg"
          description="Khối lượng đã kiểm nhận"
          icon="clipboard"
        />

        <KpiCard
          label="Giao hàng đúng hạn"
          value={kpis.on_time_delivery_pct}
          suffix="%"
          description="Theo khung giờ giao hàng"
          icon="clock"
          percentage
        />

        <KpiCard
          label="Tỷ lệ ngoại lệ"
          value={kpis.exception_pct}
          suffix="%"
          description="Nhu cầu có ngoại lệ"
          icon="warning"
          tone="amber"
          percentage
        />
      </div>

      <div className="pcr-analytics-grid">
        <ReceiptTrend trends={overview.trends ?? []} />

        <MethodChart templates={overview.templates ?? {}} />
      </div>

      <PlanExecutionProgress plans={overview.plans} />
    </div>
  )
}

/* ==========================================
   LOGISTICS REPORT
   ========================================== */

function PurchasingReport({
  overview,
  mode,
  from,
  to,
  exporting,
  exportError,
  onDownload,
}: {
  overview: Overview
  mode: string
  from: string
  to: string
  exporting: boolean
  exportError: string
  onDownload: (kind: 'csv' | 'xlsx') => void
}) {
  return (
    <div className="pcr-content pcr-report">
      <section className="pcr-panel">
        <div className="pcr-report-header">
          <div className="pcr-report-title">
            <div className="pcr-kpi-icon">
              <Icon name="report" size={23} />
            </div>

            <div>
              <h2>Báo cáo logistics</h2>

              <p>
                Tổng hợp kết quả giao nhận
                trong phạm vi được cấp quyền.
              </p>
            </div>
          </div>

          <div className="pcr-report-actions">
            <button
              type="button"
              className="pcr-button"
              disabled={exporting}
              onClick={() => onDownload('csv')}
            >
              <Icon name="download" size={16} />
              Xuất CSV
            </button>

            <button
              type="button"
              className="pcr-button pcr-button-primary"
              disabled={exporting}
              onClick={() => onDownload('xlsx')}
            >
              <Icon name="report" size={16} />
              Xuất Excel
            </button>

            <button
              type="button"
              className="pcr-button"
              onClick={() => window.print()}
            >
              <Icon name="print" size={16} />
              In / lưu PDF
            </button>
          </div>
        </div>

        <div className="pcr-report-meta">
          <div>
            <Icon name="calendar" size={18} />

            <span>
              <small>Kỳ báo cáo</small>

              <strong>
                {!from && !to
                  ? 'Toàn bộ thời gian'
                  : `${from ? deliveryDate(from) : 'Đầu kỳ'} – ${to ? deliveryDate(to) : 'Cuối kỳ'}`}
              </strong>
            </span>
          </div>

          <div>
            <Icon name="clock" size={18} />

            <span>
              <small>Cập nhật lần cuối</small>
              <strong>{runTime(overview.generated_at)}</strong>
            </span>
          </div>

          <span className="pcr-mode">
            {modeName(mode)}
          </span>
        </div>

        {exportError && (
          <p className="pcr-error" role="alert">
            {exportError}
          </p>
        )}
      </section>

      <div className="pcr-report-kpis">
        <KpiCard
          label="FinalPlan hiện hành"
          value={overview.kpis.final_plans}
          description="Kế hoạch vận chuyển"
          icon="calendar"
        />

        <KpiCard
          label="Số nhu cầu"
          value={overview.kpis.demands}
          description="Trong phạm vi mua hàng"
          icon="package"
        />

        <KpiCard
          label="Khối lượng đã nhận"
          value={overview.kpis.received_kg}
          suffix=" kg"
          description="Kết quả kiểm nhận"
          icon="clipboard"
        />

        <KpiCard
          label="Tỷ lệ ngoại lệ"
          value={overview.kpis.exception_pct}
          suffix="%"
          description="Nhu cầu có ngoại lệ"
          icon="warning"
          tone="amber"
        />
      </div>

      <PurchasingPlanTable
        plans={overview.plans}
        mode={mode}
        report
      />

      <p className="pcr-note">
        Dấu (—) thể hiện chưa có dữ liệu,
        không đồng nghĩa với giá trị bằng 0.
      </p>
    </div>
  )
}

/* ==========================================
   PURCHASING OVERVIEW
   ========================================== */

function PurchasingOverview() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()

  const [filterOpen, setFilterOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const rawTab = params.get('tab')

  const tab: Tab =
    rawTab === 'reports'
      ? 'reports'
      : rawTab === 'goods' ||
        rawTab === 'reconciliation'
        ? 'goods'
        : 'performance'

  const mode = user?.capstone_scenario
    ? 'CAPSTONE'
    : params.get('mode') === 'SIMULATION'
      ? 'SIMULATION'
      : 'COMMERCIAL_EXECUTION'

  const queryParams = new URLSearchParams(params)

  queryParams.delete('tab')
  queryParams.delete('export')
  queryParams.set('mode', mode)

  const endpoint =
    '/planning/reconciliation/purchasing/?' +
    queryParams.toString()

  const query = useDssQuery(
    useCallback(
      () => apiRequest<Overview>(endpoint),
      [endpoint],
    ),
  )

  const overview = query.data

  const tabs: {
    key: Tab
    label: string
    icon: IconName
  }[] = [
    {
      key: 'performance',
      label: 'Hiệu suất giao nhận',
      icon: 'activity',
    },

    {
      key: 'goods',
      label: 'Đối soát giao nhận',
      icon: 'clipboard',
    },

    {
      key: 'reports',
      label: 'Báo cáo logistics',
      icon: 'report',
    },
  ]

  function filter(field: string, value: string) {
    setParams(previous => {
      const next = new URLSearchParams(previous)

      if (value) {
        next.set(field, value)
      } else {
        next.delete(field)
      }

      return next
    })
  }

  function resetFilters() {
    const next = new URLSearchParams()

    next.set('tab', tab)
    next.set('mode', mode)

    setParams(next)
  }

  function selectPeriod(period: string) {
    if (period === 'custom') {
      setFilterOpen(true)
      return
    }

    const next = new URLSearchParams(params)

    if (period === 'all') {
      next.delete('from_date')
      next.delete('to_date')
    } else {
      const days = Number(period)

      if (!Number.isInteger(days) || days < 1) {
        return
      }

      const dateParts = new Intl.DateTimeFormat(
        'en-CA',
        {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        },
      ).formatToParts(new Date())

      const part = (type: string) =>
        dateParts.find(item => item.type === type)
          ?.value ?? ''

      const end =
        `${part('year')}-${part('month')}-${part('day')}`

      const start = new Date(end + 'T00:00:00Z')

      start.setUTCDate(
        start.getUTCDate() - days + 1,
      )

      next.set(
        'from_date',
        start.toISOString().slice(0, 10),
      )

      next.set('to_date', end)
    }

    setParams(next)
  }

  async function download(kind: 'csv' | 'xlsx') {
    setExporting(true)
    setExportError('')

    try {
      const response = await fetch(
        '/api' + endpoint + '&export=' + kind,
        {
          headers: {
            Authorization: 'Token ' + getToken(),
          },
        },
      )

      if (!response.ok) {
        throw new Error('Export failed')
      }

      const url = URL.createObjectURL(
        await response.blob(),
      )

      const link = document.createElement('a')

      link.href = url
      link.download = `cologi-logistics.${kind}`
      link.click()

      setTimeout(
        () => URL.revokeObjectURL(url),
        1000,
      )
    } catch {
      setExportError(
        'Không xuất được báo cáo. Vui lòng thử lại.',
      )
    } finally {
      setExporting(false)
    }
  }

  const fromDate = params.get('from_date') ?? ''
  const toDate = params.get('to_date') ?? ''

  const filterCount = Array.from(params.keys())
    .filter(key =>
      !['tab', 'mode', 'export'].includes(key),
    ).length

  return (
    <div className="purchasing-reconciliation">
      {/* HEADER */}

      <header className="pcr-page-header">
        <div>
          <h1>Hiệu suất giao nhận</h1>

          <p>
            Theo dõi kết quả nhận hàng và chất lượng
            thực hiện kế hoạch.
          </p>
        </div>

        <Link
          to="/purchasing/receipts"
          className="pcr-button"
        >
          <Icon name="calendar" size={18} />
          Lịch nhận hàng
        </Link>
      </header>

      {/* TABS */}

      <nav
        className="pcr-tabs"
        aria-label="Chức năng hiệu suất giao nhận"
      >
        {tabs.map(item => (
          <button
            key={item.key}
            type="button"
            className="pcr-tab"
            aria-pressed={item.key === tab}
            onClick={() => filter('tab', item.key)}
          >
            <Icon name={item.icon} size={19} />
            {item.label}
          </button>
        ))}
      </nav>

      {/* FILTERS */}

      <section className="pcr-filter-panel">
        <div className="pcr-filter-toolbar">
          <div className="pcr-filter-period">
            <Icon name="calendar" size={19} />

            <select
              aria-label="Khoảng thời gian"
              value={
                fromDate || toDate ? 'custom' : 'all'
              }
              onChange={event =>
                selectPeriod(event.target.value)
              }
              onClick={() => {
                if (fromDate || toDate) {
                  setFilterOpen(true)
                }
              }}
            >
              <option value="all">
                Tất cả thời gian
              </option>

              <option value="7">
                7 ngày gần nhất
              </option>

              <option value="30">
                30 ngày gần nhất
              </option>

              <option value="custom">
                Khoảng thời gian tùy chỉnh
              </option>
            </select>
          </div>

          {(fromDate || toDate) && (
            <span className="pcr-filter-date">
              {fromDate
                ? deliveryDate(fromDate)
                : 'Đầu kỳ'}

              {' – '}

              {toDate
                ? deliveryDate(toDate)
                : 'Cuối kỳ'}
            </span>
          )}

          <div className="pcr-filter-actions">
            <button
              type="button"
              className="pcr-button"
              aria-expanded={filterOpen}
              aria-controls="pcr-advanced-filters"
              onClick={() =>
                setFilterOpen(current => !current)
              }
            >
              <Icon name="filter" size={17} />

              Bộ lọc

              {filterCount > 0 && (
                <span className="pcr-filter-count">
                  {filterCount}
                </span>
              )}

              <span
                className="pcr-filter-chevron"
                data-open={filterOpen}
              >
                <Icon name="chevron" size={15} />
              </span>
            </button>

            <button
              type="button"
              className="pcr-button pcr-icon-button"
              title="Đặt lại bộ lọc"
              aria-label="Đặt lại bộ lọc"
              onClick={resetFilters}
            >
              <Icon name="reset" size={18} />
            </button>
          </div>
        </div>

        {overview && (
          <div
            id="pcr-advanced-filters"
            className="pcr-advanced-filters"
            hidden={!filterOpen}
          >
            <ReconciliationFilters
              audience="purchasing"
              params={params}
              facets={overview.facets}
              onFilter={filter}
              onReset={resetFilters}
            />
          </div>
        )}
      </section>

      {/* LOADING / ERROR */}

      {query.loading && (
        <div className="pcr-loading" role="status">
          Đang tải dữ liệu giao nhận…
        </div>
      )}

      {query.error != null && (
        <div className="pcr-error" role="alert">
          Không tải được dữ liệu giao nhận.

          <button
            type="button"
            className="pcr-button"
            onClick={query.reload}
          >
            Tải lại
          </button>
        </div>
      )}

      {/* CONTENT */}

      {overview && (
        <>
          {tab === 'performance' && (
            <PurchasingPerformance
              overview={overview}
              mode={mode}
            />
          )}

          {tab === 'goods' && (
            <PurchasingPlanTable
              plans={overview.plans}
              mode={mode}
            />
          )}

          {tab === 'reports' && (
            <PurchasingReport
              overview={overview}
              mode={mode}
              from={fromDate}
              to={toDate}
              exporting={exporting}
              exportError={exportError}
              onDownload={kind => {
                void download(kind)
              }}
            />
          )}
        </>
      )}
    </div>
  )
}

/* ==========================================
   PURCHASING DETAIL
   ========================================== */

function PurchasingReconciliationDetail() {
  const [params] = useSearchParams()

  const backParams = new URLSearchParams(params)

  backParams.set('tab', 'goods')

  return (
    <div className="purchasing-reconciliation pcr-detail-page">
      <Link
        className="pcr-button pcr-detail-back"
        to={`${ROOT}?${backParams.toString()}`}
      >
        <Icon name="back" size={18} />
        Quay lại đối soát giao nhận
      </Link>

      <header className="pcr-page-header">
        <div>
          <h1>Chi tiết đối soát giao nhận</h1>

          <p>
            Kiểm tra kết quả nhận hàng theo SKU,
            chênh lệch kiểm nhận và bằng chứng đối soát.
          </p>
        </div>
      </header>

      <div className="pcr-detail-content">
        <ReconciliationWorkspace audience="purchasing" />
      </div>
    </div>
  )
}

/* ==========================================
   PAGE ENTRY
   ========================================== */

export default function PurchasingReconciliationPage() {
  const { code } = useParams()

  if (code) {
    return (
      <PurchasingReconciliationDetail key={code} />
    )
  }

  return <PurchasingOverview />
}
